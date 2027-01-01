'use strict';
/* 11/12 (passo 8 do WMS) — 📋 AS TAREFAS DO ESTOQUISTA: a fila única (lib/galpao-tarefas), o "não tem aqui" que ninguém recontou
   (lib/galpao-separacao › recontarAbertos) e as rotas (lib/checkout/rotas-galpao-tarefas), com os arquivos de verdade. Prova:
   A. o admin cria (o texto, a prioridade 🔴 🟡 🟢, a posição, o produto, pra quem — com nome já é dele) e o que é recusado; o
      recibo da ação de criar (Codex, revisão de 11/12: a resposta perdida e o Criar de novo — a mesma tarefa, nunca duas);
   B. a fila: 🔴 → 🟡 → 🟢; dentro, as minhas, as livres, as dos outros; a mais velha primeiro; o SINAL (as novas depois do visto);
      as do sistema entram (só 🟡 e 🟢: a malformada fica fora, nunca inventada);
   C. pegar (a com outro: 409), soltar (só quem pegou ou o admin; volta pra todos), feito (a do sistema não; a com posição pede o
      bipe DELA — a outra não marca), cancelar; as feitas (quem e quando) e a limpeza das velhas;
   D. o arquivo que não lê: o erro, e nada gravado por cima; não gravou: diz;
   E. o recontar: só a posição com o produto que ninguém contou DEPOIS do "não tem aqui";
   F. as rotas: a sessão, só admin cria/cancela, a posição pelo cadastro (a etiqueta), as do sistema montadas da contagem e das
      listas (recontar 🟡, caixa master sem resposta 🟢 e sem medida 🟢 — uma por posição, fora a área de defeito), a fonte que não
      lê vira aviso (nunca "nenhuma tarefa" calado), o bipe errado não marca. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-tarefas-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
const G = require('../lib/galpao-enderecos');
const GT = require('../lib/galpao-tarefas');
const { criar: criarEstoque } = require('../lib/galpao-estoque');
const { criar: criarListas } = require('../lib/galpao-separacao');
const R = require('../lib/checkout/rotas-galpao-tarefas');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

(async () => {
  /* ═══ A — criar ═══ */
  let relogio = Date.parse('2026-12-11T12:00:00Z');
  const agora = () => relogio;
  const tick = () => { relogio += 1000; };   /* (o relógio anda quando o teste manda: a ordem pela hora é a do teste) */
  const ARQ = path.join(tmp, 'tarefas.json');
  const T = GT.criar({ arquivo: ARQ, agora });
  for (const [o, st, re] of [
    [{ titulo: 'x', prioridade: 'verde' }, 401, /precisa estar logado/],
    [{ quem: 'chefe', titulo: '   ', prioridade: 'verde' }, 400, /escreva o que é pra fazer/],
    [{ quem: 'chefe', titulo: 'x'.repeat(201), prioridade: 'verde' }, 400, /passou de 200 letras/],
    [{ quem: 'chefe', titulo: 'x', prioridade: 'roxa' }, 400, /escolha a prioridade/],
    [{ quem: 'chefe', titulo: 'x' }, 400, /escolha a prioridade/],
  ]) { const r = T.criarTarefa(o); assert.ok(r.ok === false && r.st === st && re.test(r.erro), JSON.stringify([o, r])); }
  assert.ok(!fs.existsSync(ARQ), 'recusada: nada gravado');
  tick(); const a1 = T.criarTarefa({ quem: 'chefe', titulo: '  juntar   o 10-PLY  ', prioridade: 'verde' }).tarefa;
  assert.deepStrictEqual([a1.titulo, a1.prioridade, a1.origem, a1.criada_por, a1.criada_em, 'pegou' in a1, /^T[a-z0-9]{6,}$/.test(a1.id)],
    ['juntar o 10-PLY', 'verde', 'admin', 'chefe', '2026-12-11T12:00:01.000Z', false, true], 'criada: o texto limpo, quem e quando');
  tick(); const a2 = T.criarTarefa({ quem: 'chefe', titulo: 'descer a caixa', prioridade: 'vermelha', posicao: 'A-01-01-01', sku: ' p1 ', para: ' Lucas ' }).tarefa;
  assert.deepStrictEqual([a2.posicao, a2.sku, a2.para, a2.pegou], ['A-01-01-01', 'P1', 'Lucas', { quem: 'Lucas', em: '2026-12-11T12:00:02.000Z' }], 'com nome: já é dele');
  tick(); const a3 = T.criarTarefa({ quem: 'chefe', titulo: 'varrer', prioridade: 'amarela' }).tarefa;
  tick(); const a4 = T.criarTarefa({ quem: 'chefe', titulo: 'conferir A-02', prioridade: 'amarela', posicao: 'A-01-02-01' }).tarefa;
  /* (Codex, revisão de 11/12 — item 7) O RECIBO DA AÇÃO DE CRIAR: a 🔴 pra Ana gravou, a resposta se perdeu e o admin tocou Criar de
     novo — o mesmo envio devolve a que já existe (uma tarefa só); outro envio (outra ação) com o mesmo texto cria outra; o recibo sai
     com a tarefa */
  { let r3 = Date.parse('2026-12-11T12:00:00Z');
    const A3 = path.join(tmp, 't3.json'), T3 = GT.criar({ arquivo: A3, agora: () => r3 });
    const nova = (x) => T3.criarTarefa(Object.assign({ quem: 'chefe', titulo: 'descer a caixa da A-08', prioridade: 'vermelha', para: 'Ana' }, x));
    for (const e of ['curto', 'tem espaço aqui', 'x'.repeat(65), 12345678, { a: 1 }]) assert.deepStrictEqual([nova({ envio: e }).st, nova({ envio: e }).erro], [400, 'envio inválido'], JSON.stringify(e));
    assert.ok(!fs.existsSync(A3), 'envio inválido: nada gravado');
    const t1 = nova({ envio: 'tf-ana-0001' });
    r3 += 1000; const t1b = nova({ envio: 'tf-ana-0001' });
    r3 += 1000; const t1c = nova({ envio: 'tf-ana-0001', titulo: 'outro texto', prioridade: 'verde' });
    assert.deepStrictEqual([t1.ok, 'repetido' in t1, t1b.repetido, t1b.tarefa, t1c.repetido, t1c.tarefa], [true, false, true, t1.tarefa, true, t1.tarefa], 'o mesmo envio: a que já existe');
    const lerA3 = () => JSON.parse(fs.readFileSync(A3, 'utf8'));
    assert.deepStrictEqual([Object.keys(lerA3().tarefas), T3.listar({ quem: 'Ana' }).tarefas.map((t) => t.id)], [[t1.tarefa.id], [t1.tarefa.id]], 'uma tarefa só (aberta, pra Ana)');
    r3 += 1000; const t2 = nova({ envio: 'tf-ana-0002' });
    r3 += 1000; const t3 = nova({});
    assert.deepStrictEqual([t2.ok, 'repetido' in t2, t2.tarefa.id !== t1.tarefa.id, t3.ok, Object.keys(lerA3().tarefas).length], [true, false, true, true, 3], 'outra ação (outro envio, ou sem envio): outra tarefa com o mesmo texto');
    assert.deepStrictEqual(lerA3().recibos, { 'tf-ana-0001': { id: t1.tarefa.id, em: t1.tarefa.criada_em }, 'tf-ana-0002': { id: t2.tarefa.id, em: t2.tarefa.criada_em } }, 'o recibo de cada envio');
    r3 += 1000; assert.strictEqual(T3.cancelar({ id: t1.tarefa.id, quem: 'chefe' }).ok, true);
    assert.deepStrictEqual([nova({ envio: 'tf-ana-0001' }).repetido, Object.keys(lerA3().tarefas).length], [true, 3], 'cancelada: o mesmo envio continua sendo ela (não cria outra)');
    r3 += 31 * 86400000; nova({ titulo: 'um mês depois' });
    assert.deepStrictEqual([Object.keys(lerA3().recibos), lerA3().tarefas[t1.tarefa.id]], [['tf-ana-0002'], undefined], 'a tarefa velha saiu: o recibo dela também'); }

  /* ═══ B — a fila ═══ */
  const SIS = [
    { id: 'sis:rc:A-01-01-02|P2', tipo: 'recontar', prioridade: 'amarela', titulo: 'Recontar P2 em A-01-01-02', posicao: 'A-01-01-02', sku: 'P2', criada_em: '2026-12-11T11:00:00.000Z', link: '/x/localizacao?pos=A-01-01-02' },
    { id: 'sis:mp:A-01-02-02', tipo: 'master', prioridade: 'verde', titulo: 'Responder em A-01-02-02', criada_em: '2026-12-01T10:00:00.000Z' },
    { id: 'sis:rc:X', prioridade: 'vermelha', titulo: 'o sistema não manda 🔴' },
    { id: 'sis:mp:Y', prioridade: 'verde', titulo: '  ' },
    { id: 'T1234567', prioridade: 'verde', titulo: 'não é do sistema' },
    { id: 'sis:zz zz', prioridade: 'verde', titulo: 'id torto' },
    null,
  ];
  let L = T.listar({ quem: 'ana', sistema: SIS });
  assert.deepStrictEqual(L.tarefas.map((t) => [t.id, t.estado]), [[a2.id, 'de_outro'], ['sis:rc:A-01-01-02|P2', 'livre'], [a3.id, 'livre'], [a4.id, 'livre'], ['sis:mp:A-01-02-02', 'livre'], [a1.id, 'livre']],
    'a fila: 🔴, 🟡 (a do sistema é a mais velha), 🟢 (a do sistema de 01/12 antes); a malformada fica fora');
  assert.deepStrictEqual([L.tarefas[1].origem, L.tarefas[1].link, L.tarefas[0].pegou, L.novas, L.visto_em], ['sistema', '/x/localizacao?pos=A-01-01-02', { quem: 'Lucas', em: '2026-12-11T12:00:02.000Z' }, 5, null], 'as novas: as que não estão com outro');
  /* (18/12, D20) a 🔴 do sistema: só a da ⬇️ reposição urgente ('sis:rp:') — outra 🔴 do sistema continua fora */
  { const Lr = T.listar({ quem: 'ana', sistema: [{ id: 'sis:rp:A-09-01-01|P9', prioridade: 'vermelha', titulo: 'Repor P9 na A-09-01-01 (1 caixa)' }, { id: 'sis:mp:A-09-01-02', prioridade: 'vermelha', titulo: 'x' }] });
    assert.deepStrictEqual(Lr.tarefas.filter((t) => t.origem === 'sistema').map((t) => [t.id, t.prioridade]), [['sis:rp:A-09-01-01|P9', 'vermelha']], 'só a reposição urgente é 🔴 do sistema'); }
  L = T.listar({ quem: 'LUCAS', sistema: SIS });
  assert.deepStrictEqual([L.tarefas[0].estado, L.novas], ['minha', 6], 'o nome sem diferença de maiúscula');
  /* dentro da mesma cor: a minha, a livre, a de outro — mesmo a de outro sendo a mais velha */
  { let r2 = relogio; const T2 = GT.criar({ arquivo: path.join(tmp, 'ordem.json'), agora: () => r2 });   /* (com o relógio dela: o de cima não anda) */
    const o1 = T2.criarTarefa({ quem: 'chefe', titulo: 'a do Lucas', prioridade: 'amarela', para: 'Lucas' }).tarefa;
    r2 += 1000; const o2 = T2.criarTarefa({ quem: 'chefe', titulo: 'a livre', prioridade: 'amarela' }).tarefa;
    r2 += 1000; const o3 = T2.criarTarefa({ quem: 'chefe', titulo: 'a da Ana', prioridade: 'amarela', para: 'ana' }).tarefa;
    assert.deepStrictEqual(T2.listar({ quem: 'ana' }).tarefas.map((t) => [t.id, t.estado]), [[o3.id, 'minha'], [o2.id, 'livre'], [o1.id, 'de_outro']], 'na mesma cor: minha, livre, de outro'); }
  tick(); const v = T.visto({ quem: 'Ana' });
  assert.deepStrictEqual([v.ok, v.visto_em, T.listar({ quem: 'ana', sistema: SIS }).novas], [true, '2026-12-11T12:00:05.000Z', 0], 'abriu a lista: o sinal apaga');
  tick(); const a5 = T.criarTarefa({ quem: 'chefe', titulo: 'nova depois', prioridade: 'verde' }).tarefa;
  assert.strictEqual(T.listar({ quem: 'ana', sistema: SIS }).novas, 1, 'a que chegou depois do visto acende o sinal');
  assert.deepStrictEqual([T.visto({}).st, T.listar({ sistema: [] }).novas], [401, 4], 'sem nome: o visto não vale, e tudo é novo (menos a que está com o Lucas)');

  /* ═══ C — pegar, soltar, feito, cancelar ═══ */
  let r = T.pegar({ id: a3.id, quem: 'ana' });
  assert.deepStrictEqual([r.ok, r.tarefa.estado, r.tarefa.pegou.quem], [true, 'minha', 'ana']);
  assert.deepStrictEqual([T.pegar({ id: a3.id, quem: 'bia' }).st, T.pegar({ id: a3.id, quem: 'bia' }).erro], [409, 'essa tarefa está com ana'], 'com outro: não');
  assert.strictEqual(T.pegar({ id: a3.id, quem: 'ANA' }).ok, true, 'a mesma pessoa: nada muda');
  assert.deepStrictEqual([T.pegar({ id: 'T0000000x', quem: 'ana' }).st, T.pegar({ id: 'lixo', quem: 'ana' }).st, T.pegar({ id: a3.id }).st], [404, 400, 401]);
  /* as do sistema: a que está na lista de agora; a que sumiu (feita) não */
  r = T.pegar({ id: 'sis:rc:A-01-01-02|P2', quem: 'bia', sistema: SIS });
  assert.deepStrictEqual([r.ok, r.tarefa.estado, T.listar({ quem: 'ana', sistema: SIS }).tarefas.find((t) => t.id === 'sis:rc:A-01-01-02|P2').estado], [true, 'minha', 'de_outro']);
  const FONTES = ['rc', 'mp', 'et'], pegas = () => Object.keys(JSON.parse(fs.readFileSync(ARQ, 'utf8')).pegas).sort();
  assert.deepStrictEqual([T.pegar({ id: 'sis:rc:A-01-01-02|P2', quem: 'ana', sistema: SIS }).st, T.pegar({ id: 'sis:rc:A-01-01-02|P2', quem: 'ana', sistema: [], fontes: FONTES }).st], [409, 404]);
  /* (Codex #1232) a que não está na lista porque a fonte dela NÃO carregou: não sei — nunca "já foi feita" */
  for (const f of [['mp', 'et'], undefined]) {
    r = T.pegar({ id: 'sis:rc:A-01-01-02|P2', quem: 'ana', sistema: [], fontes: f });
    assert.deepStrictEqual([r.st, r.erro], [503, 'não consegui ler agora as tarefas do sistema — nada foi mudado, tente de novo'], JSON.stringify(f));
  }
  /* a pega da do sistema que sumiu sai junto com a próxima pega — só se a fonte dela carregou (a fonte que não leu não diz que a
     tarefa foi feita: a pega fica) */
  T.pegar({ id: 'sis:mp:A-01-02-02', quem: 'bia', sistema: SIS.slice(1), fontes: ['mp', 'et'] });
  assert.deepStrictEqual(pegas(), ['sis:mp:A-01-02-02', 'sis:rc:A-01-01-02|P2'], 'o recontar não carregou: a pega dele fica');
  T.soltar({ id: 'sis:mp:A-01-02-02', quem: 'bia', sistema: SIS, fontes: FONTES });
  T.pegar({ id: 'sis:mp:A-01-02-02', quem: 'bia', sistema: SIS.slice(1), fontes: FONTES });
  assert.deepStrictEqual(pegas(), ['sis:mp:A-01-02-02'], 'a pega da que sumiu (feita) foi limpa');
  /* soltar */
  assert.deepStrictEqual([T.soltar({ id: a2.id, quem: 'ana' }).st, T.soltar({ id: a2.id, quem: 'ana' }).erro], [403, 'essa tarefa está com Lucas — só ele (ou o admin) solta']);
  r = T.soltar({ id: a2.id, quem: 'chefe', admin: true });
  assert.deepStrictEqual([r.ok, r.tarefa.estado, 'para' in JSON.parse(fs.readFileSync(ARQ, 'utf8')).tarefas[a2.id]], [true, 'livre', false], 'o admin solta: volta pra todos');
  assert.deepStrictEqual([T.soltar({ id: a1.id, quem: 'ana' }).ok, T.soltar({ id: 'sis:mp:A-01-02-02', quem: 'bia', sistema: SIS }).ok], [true, true], 'a livre: ok; a do sistema: solta');
  assert.strictEqual(T.listar({ quem: 'ana', sistema: SIS }).tarefas.find((t) => t.id === 'sis:mp:A-01-02-02').estado, 'livre');
  /* (Codex #1232) a do sistema que VOLTA depois de feita volta livre: a pega de antes de ela nascer de novo não vale */
  { let r3 = Date.parse('2026-12-11T12:00:00Z'); const T3 = GT.criar({ arquivo: path.join(tmp, 'volta.json'), agora: () => r3 });
    const rc1 = { id: 'sis:rc:A-01-01-01|P1', prioridade: 'amarela', titulo: 'Recontar P1', criada_em: '2026-12-11T11:00:00.000Z' };
    const mp1 = { id: 'sis:mp:A-01-02-01', prioridade: 'verde', titulo: 'Responder em A-01-02-01', criada_em: '2026-12-11T10:00:00.000Z' };
    const pg3 = () => JSON.parse(fs.readFileSync(path.join(tmp, 'volta.json'), 'utf8')).pegas;
    assert.ok(T3.pegar({ id: rc1.id, quem: 'ana', sistema: [rc1, mp1], fontes: FONTES }).ok && T3.pegar({ id: mp1.id, quem: 'ana', sistema: [rc1, mp1], fontes: FONTES }).ok);
    r3 += 3600000;   /* a Ana recontou (a tarefa sumiu); a separação marcou de novo às 12:30 — é outra vez */
    const rc2 = Object.assign({}, rc1, { criada_em: '2026-12-11T12:30:00.000Z' });
    /* a caixa master: ela respondeu a mais velha, mas sobrou produto contado ANTES de ela pegar — a mesma vez, segue dela */
    const mp2 = Object.assign({}, mp1, { criada_em: '2026-12-11T11:30:00.000Z' });
    const ver = (q) => T3.listar({ quem: q, sistema: [rc2, mp2] }).tarefas.map((t) => [t.id, t.estado]);
    assert.deepStrictEqual([ver('bia'), ver('ana')], [[[rc1.id, 'livre'], [mp1.id, 'de_outro']], [[rc1.id, 'livre'], [mp1.id, 'minha']]], 'o recontar de novo: livre pra todos; a caixa da mesma vez: da Ana');
    assert.deepStrictEqual([T3.soltar({ id: rc1.id, quem: 'carlos', sistema: [rc2, mp2], fontes: FONTES }).ok, T3.pegar({ id: mp1.id, quem: 'bia', sistema: [rc2, mp2], fontes: FONTES }).st], [true, 409], 'a pega velha não segura ninguém; a da mesma vez, sim');
    r = T3.pegar({ id: rc1.id, quem: 'bia', sistema: [rc2, mp2], fontes: FONTES });
    assert.deepStrictEqual([r.ok, r.tarefa.estado, pg3()[rc1.id].quem], [true, 'minha', 'bia'], 'a Bia pega a vez nova (sem o 409 da pega velha)');
    /* a pega velha de uma que voltou sai na próxima pega (a da mesma vez fica) */
    r3 += 60000; const mp3 = Object.assign({}, mp1, { criada_em: '2026-12-11T13:00:30.000Z' });
    T3.soltar({ id: rc1.id, quem: 'bia', sistema: [rc2, mp2], fontes: FONTES });
    T3.pegar({ id: rc1.id, quem: 'bia', sistema: [rc2, mp3], fontes: FONTES });
    assert.deepStrictEqual(Object.keys(pg3()), [rc1.id], 'a pega da caixa de antes (a tarefa voltou depois) saiu'); }
  /* feito */
  assert.deepStrictEqual([T.feito({ id: 'sis:rc:A-01-01-02|P2', quem: 'bia' }).st, T.feito({ id: a3.id, quem: 'bia' }).st, T.feito({ id: a3.id }).st], [400, 409, 401]);
  r = T.feito({ id: a4.id, quem: 'bia' });
  assert.deepStrictEqual([r.st, r.erro], [400, 'bipe a etiqueta da posição A-01-02-01 pra confirmar'], 'com posição: o bipe');
  r = T.feito({ id: a4.id, quem: 'bia', posicao: 'A-01-01-01' });
  assert.deepStrictEqual([r.st, /não é a da tarefa \(A-01-02-01\) — nada foi marcado/.test(r.erro), 'feita' in JSON.parse(fs.readFileSync(ARQ, 'utf8')).tarefas[a4.id]], [400, true, false], 'a posição errada: não marca');
  tick(); r = T.feito({ id: a4.id, quem: 'bia', posicao: 'A-01-02-01' });
  assert.deepStrictEqual([r.ok, r.tarefa.feita.quem, r.tarefa.feita.bipe], [true, 'bia', 'A-01-02-01'], 'o bipe certo: feita, com quem e quando');
  assert.deepStrictEqual([T.feito({ id: a4.id, quem: 'bia', posicao: 'A-01-02-01' }).erro, T.listar({ quem: 'bia', sistema: [] }).tarefas.some((t) => t.id === a4.id)], ['essa tarefa já foi feita por bia', false], 'feita: sai da fila');
  tick(); const f3 = T.feito({ id: a3.id, quem: 'ANA' }).ok; tick(); const f1 = T.feito({ id: a1.id, quem: 'bia' }).ok;
  assert.deepStrictEqual([f3, f1], [true, true], 'sem posição: o ✅ (a livre, quem fizer)');
  tick(); r = T.feito({ id: a2.id, quem: 'chefe', admin: true, posicao: 'A-01-01-01' }); assert.strictEqual(r.ok, true, 'o admin marca a de qualquer um');
  /* cancelar */
  assert.strictEqual(T.cancelar({ id: 'sis:mp:A-01-02-02', quem: 'chefe' }).st, 400);
  tick(); r = T.cancelar({ id: a5.id, quem: 'chefe' });
  assert.deepStrictEqual([r.ok, r.tarefa.cancelada.quem, T.cancelar({ id: a5.id, quem: 'chefe' }).erro, T.pegar({ id: a5.id, quem: 'ana' }).st], [true, 'chefe', 'essa tarefa foi cancelada', 409]);
  const F = T.feitas({ dias: 7 });
  assert.deepStrictEqual(F.tarefas.map((t) => [t.id, t.feita ? t.feita.quem : 'cancelada']), [[a5.id, 'cancelada'], [a2.id, 'chefe'], [a1.id, 'bia'], [a3.id, 'ANA'], [a4.id, 'bia']], 'as feitas: a mais nova primeiro');
  /* a de mais de 30 dias sai na próxima gravação; MAX_ABERTAS */
  relogio += 31 * 86400000;
  T.criarTarefa({ quem: 'chefe', titulo: 'depois de um mês', prioridade: 'verde' });
  assert.deepStrictEqual([T.feitas({ dias: 30 }).tarefas.length, Object.keys(JSON.parse(fs.readFileSync(ARQ, 'utf8')).tarefas).length], [0, 1], 'as feitas velhas saíram');
  { const T2 = GT.criar({ arquivo: path.join(tmp, 't2.json'), agora });
    for (let i = 0; i < GT.MAX_ABERTAS; i++) assert.strictEqual(T2.criarTarefa(Object.assign({ quem: 'chefe', titulo: 't' + i, prioridade: 'verde' }, i === 0 ? { envio: 'tf-teto-0001' } : {})).ok, true);
    r = T2.criarTarefa({ quem: 'chefe', titulo: 'uma a mais', prioridade: 'verde' });
    assert.deepStrictEqual([r.st, /já tem 300 tarefas abertas/.test(r.erro)], [409, true], 'o teto das abertas');
    r = T2.criarTarefa({ quem: 'chefe', titulo: 't0', prioridade: 'verde', envio: 'tf-teto-0001' });
    assert.deepStrictEqual([r.ok, r.repetido, r.tarefa.titulo], [true, true, 't0'], 'no teto, o Criar de novo de uma que já foi: ela (não o 409)'); }

  /* ═══ D — o arquivo ═══ */
  { const bom = fs.readFileSync(ARQ, 'utf8');
    for (const lixo of ['{ quebrado', '[]', '{"tarefas":[]}']) {
      fs.writeFileSync(ARQ, lixo);
      assert.deepStrictEqual([T.listar({ quem: 'ana' }).ok, T.criarTarefa({ quem: 'chefe', titulo: 'x', prioridade: 'verde' }).st, T.visto({ quem: 'ana' }).st, fs.readFileSync(ARQ, 'utf8')], [false, 500, 500, lixo], lixo + ': erro, e nada por cima');
    }
    fs.writeFileSync(ARQ, bom);
    const trava = ARQ + '.tmp-' + process.pid; fs.mkdirSync(trava);
    r = T.criarTarefa({ quem: 'chefe', titulo: 'x', prioridade: 'verde' }); fs.rmdirSync(trava);
    assert.deepStrictEqual([r.st, r.erro, fs.readFileSync(ARQ, 'utf8')], [500, 'não consegui gravar as tarefas do galpão — nada foi mudado', bom], 'não gravou: diz');
    assert.throws(() => GT.criar({}), /falta o arquivo/); }

  /* ═══ E — o recontar ═══ */
  const dirE = path.join(tmp, 'emp-e'); fs.mkdirSync(dirE);
  const E = criarEstoque({ arquivo: path.join(dirE, 'galpao-estoque.json') });
  const conta = (endereco, sku, qtd, em) => { const x = E.definir({ endereco, sku, qtd, master: false, quem: 'ana', agora: Date.parse(em) }); assert.ok(x.ok, JSON.stringify(x)); };
  conta('A-01-01-01', 'P1', 5, '2026-12-11T08:00:00Z');   /* contada ANTES do "não tem aqui" */
  conta('A-01-01-02', 'P2', 5, '2026-12-11T08:00:00Z');   /* recontada DEPOIS (abaixo) */
  conta('A-01-02-01', 'P3', 5, '2026-12-11T08:00:00Z');   /* o produto saiu da posição */
  const SEPF = path.join(dirE, 'galpao-separacao.json');
  fs.writeFileSync(SEPF, JSON.stringify({ listas: {}, recontar: {
    'A-01-01-01|P1': { em: '2026-12-11T09:00:00.000Z', quem: 'bia', lista: 'L1' },
    'A-01-01-02|P2': { em: '2026-12-11T09:00:00.000Z', quem: 'bia', lista: 'L1' },
    'A-01-02-01|P3': { em: '2026-12-11T09:00:00.000Z', quem: 'bia', lista: 'L1' },
    'B-09-09-09|P9': { em: '2026-12-11T09:00:00.000Z' },
    'torto': { em: 'x' }, '|P1': { em: 'x' }, 'A-01|': { em: 'x' }, 'A-01-01-01|P5': null, 'A-01-01-01|P6': { quem: 'sem data' },
  } }));
  conta('A-01-01-01', 'P6', 5, '2026-12-11T08:00:00Z');   /* (a marca sem data, numa posição que tem o produto: fica fora) */
  conta('A-01-01-02', 'P2', 4, '2026-12-11T10:00:00Z');
  E.definir({ endereco: 'A-01-02-01', sku: 'P3', qtd: 0, quem: 'ana', agora: Date.parse('2026-12-11T08:30:00Z') });
  const LS = criarListas({ arquivo: SEPF, estoque: E, ehDefeito: () => false });
  assert.deepStrictEqual(LS.recontarAbertos(), { ok: true, itens: [{ endereco: 'A-01-01-01', sku: 'P1', em: '2026-12-11T09:00:00.000Z', quem: 'bia', lista: 'L1' }] },
    'só a que ninguém recontou depois e ainda tem o produto');
  { const bom = fs.readFileSync(SEPF, 'utf8'); fs.writeFileSync(SEPF, '{ quebrado');
    assert.strictEqual(LS.recontarAbertos().ok, false, 'as listas ilegíveis: o erro'); fs.writeFileSync(SEPF, bom);
    const ruim = criarListas({ arquivo: SEPF, estoque: Object.assign({}, E, { contagensDeVarios: () => ({ ok: false, erro: 'contagem ilegível' }) }), ehDefeito: () => false });
    assert.deepStrictEqual(ruim.recontarAbertos(), { ok: false, erro: 'contagem ilegível' }, 'a contagem ilegível: o erro');
    const semFn = criarListas({ arquivo: SEPF, estoque: Object.assign({}, E, { contagensDeVarios: undefined }), ehDefeito: () => false });
    assert.strictEqual(semFn.recontarAbertos().ok, false);
    fs.writeFileSync(path.join(tmp, 'vazio.json'), JSON.stringify({ listas: {} }));
    assert.deepStrictEqual(criarListas({ arquivo: path.join(tmp, 'vazio.json'), estoque: semFn && Object.assign({}, E, { contagensDeVarios: undefined }), ehDefeito: () => false }).recontarAbertos(), { ok: true, itens: [] }, 'sem marca: nada (nem lê a contagem)'); }

  /* ═══ F — as rotas ═══ */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos, 'x');
  const LOC = G.buscar('A-01-02-02').endereco;
  const json = (res, st, corpo) => { res.st = st; res.corpo = corpo; };
  let defeitos = new Set(['A-01-02-02']);
  const h = R.criar({ prefixo: '/emp', json, readBody: async (req) => { if (req.corpo === 'ESTOURA') throw new Error('x'); return req.corpo; },
    validarSessao: (c) => { const m = /u=([A-Za-z]+)/.exec(c || ''); return m ? { nome: m[1] } : null; },
    souAdmin: (n) => n === 'chefe', CACHE_DIR: dirE, agora, ehDefeito: (e) => { if (e === 'QUEBRA') throw new Error('x'); return defeitos.has(e); } });
  const pedir = async (method, rota, corpo, quem) => {
    const res = {};
    const u = new URL('http://x' + rota);
    const pegou = await h({ headers: quem ? { cookie: 'u=' + quem } : {}, corpo }, res, u, method);
    return { pegou, st: res.st, c: res.corpo };
  };
  assert.throws(() => R.criar({ prefixo: '/emp' }), /falta json/);
  assert.deepStrictEqual((await pedir('GET', '/emp/outra')).pegou, false, 'outro caminho: não é com ela');
  for (const rota of ['/emp/galpao-tarefas', '/emp/galpao-tarefas-criar', '/emp/galpao-tarefas-visto']) assert.deepStrictEqual([(await pedir('POST', rota, {})).st], [401], rota + ': sem sessão');
  /* a contagem da empresa: P4 sem resposta em A-01-01-01 e em A-01-02-01; P5 caixa master sem medida em A-01-02-01; P6 sem resposta na área de defeito */
  for (const [e, s, q] of [['A-01-01-01', 'P4', 3], ['A-01-02-01', 'P4', 2], ['A-01-02-01', 'P7', 2], ['A-01-02-02', 'P6', 1]]) assert.ok(E.definir({ endereco: e, sku: s, qtd: q, quem: 'ana', agora: Date.parse('2026-12-02T08:00:00Z') }).ok);
  assert.ok(E.definir({ endereco: 'A-01-02-01', sku: 'P5', qtd: 6, master: true, por_caixa: 3, quem: 'ana', agora: Date.parse('2026-12-03T08:00:00Z') }).ok);
  /* (v153) a caixa master medida mas SEM código também vira tarefa (etiquetar — o "medir" sumiu: o etiquetar pede a 📏 que faltar) */
  assert.ok(E.definir({ endereco: 'A-01-01-02', sku: 'P8', qtd: 8, master: true, por_caixa: 4, medida: { l: 40, a: 30, p: 20 }, quem: 'ana', agora: Date.parse('2026-12-04T08:00:00Z') }).ok);
  /* (v155) as peças que a contagem marcou SEM ETIQUETA EAN: uma tarefa por posição, desde quando ficou marcada (a da área de defeito fica fora) */
  for (const [e, s, q, t] of [['A-01-01-02', 'P9', 5, '2026-12-05T08:00:00Z'], ['A-01-01-02', 'P10', 2, '2026-12-05T09:00:00Z'], ['A-01-02-02', 'P11', 1, '2026-12-05T08:00:00Z']]) assert.ok(E.definir({ endereco: e, sku: s, qtd: q, master: false, sem_ean: true, quem: 'ana', agora: Date.parse(t) }).ok);
  let x = await pedir('GET', '/emp/galpao-tarefas', null, 'ana');
  assert.deepStrictEqual([x.st, x.c.ok, x.c.eu, x.c.admin, x.c.avisos, 'feitas' in x.c], [200, true, 'ana', false, [], false]);
  const sis = x.c.tarefas.filter((t) => t.origem === 'sistema');
  assert.deepStrictEqual(sis.map((t) => [t.id, t.prioridade, t.titulo, t.posicao || null, t.link]), [
    ['sis:rc:A-01-01-01|P1', 'amarela', 'Recontar P1 em A-01-01-01', 'A-01-01-01', '/emp/localizacao?pos=A-01-01-01'],
    ['sis:mp:A-01-01-01', 'verde', 'Responder "Caixa master fechada?" em A-01-01-01 (1 produto)', 'A-01-01-01', '/emp/localizacao-caixas'],
    ['sis:mp:A-01-02-01', 'verde', 'Responder "Caixa master fechada?" em A-01-02-01 (2 produtos)', 'A-01-02-01', '/emp/localizacao-caixas'],
    ['sis:et:A-01-02-01', 'verde', 'Etiquetar as caixas master de A-01-02-01 (1 produto)', 'A-01-02-01', '/emp/localizacao?pos=A-01-02-01'],
    ['sis:et:A-01-01-02', 'verde', 'Etiquetar as caixas master de A-01-01-02 (1 produto)', 'A-01-01-02', '/emp/localizacao?pos=A-01-01-02'],
    ['sis:ea:A-01-01-02', 'verde', 'Etiquetar o EAN em A-01-01-02 (2 produtos)', 'A-01-01-02', '/emp/localizacao?pos=A-01-01-02'],
  ], 'as do sistema: recontar 🟡, a caixa sem resposta, a sem etiqueta (medida ou não) e o sem etiqueta EAN 🟢 (uma por posição; a área de defeito fica fora)');
  assert.deepStrictEqual([sis[5].tipo, sis[5].criada_em, sis[5].detalhe], ['ean', '2026-12-05T08:00:00.000Z', 'no 📍 Mapeamento: a 🏷️ etiqueta do produto, cole nas peças e toque ✅ Etiquetei'], '(v155) desde a marca mais velha da posição');
  assert.deepStrictEqual([sis[0].detalhe, sis[1].criada_em, sis[1].detalhe, sis[3].detalhe], ['a separação não achou o produto aqui (bia) — até alguém contar, ela não tira daqui', '2026-12-02T08:00:00.000Z', undefined,
    'no 📍 Mapeamento: 🏷️ Etiquetar — as etiquetas saem no notebook (🏷️ Endereços › 📦 Caixas master)']);
  /* a área de defeito e o recontar dela */
  defeitos = new Set(['A-01-01-01', 'A-01-02-02']);
  x = await pedir('GET', '/emp/galpao-tarefas', null, 'ana');
  assert.deepStrictEqual(x.c.tarefas.filter((t) => t.origem === 'sistema').map((t) => t.id), ['sis:mp:A-01-02-01', 'sis:et:A-01-02-01', 'sis:et:A-01-01-02', 'sis:ea:A-01-01-02'], 'a área de defeito fica fora');
  defeitos = new Set(['A-01-02-02']);
  /* a fonte que não lê: o aviso (e as outras continuam) */
  { assert.strictEqual((await pedir('POST', '/emp/galpao-tarefas-pegar', { id: 'sis:rc:A-01-01-01|P1' }, 'ana')).st, 200);
    const bom = fs.readFileSync(SEPF, 'utf8'); fs.writeFileSync(SEPF, '{ quebrado');
    x = await pedir('GET', '/emp/galpao-tarefas', null, 'ana');
    assert.deepStrictEqual([x.st, x.c.avisos, x.c.tarefas.filter((t) => t.origem === 'sistema').length], [200, ['as posições pra recontar não carregaram: não consegui ler as listas de separação — nada foi mudado'], 5], 'as listas ilegíveis: o aviso');
    /* (Codex #1232) pegar outra com o recontar sem ler: a pega da Ana no recontar fica; e o recontar responde "não sei" (503) */
    assert.deepStrictEqual([(await pedir('POST', '/emp/galpao-tarefas-pegar', { id: 'sis:mp:A-01-02-01' }, 'bia')).st, (await pedir('POST', '/emp/galpao-tarefas-pegar', { id: 'sis:rc:A-01-01-01|P1' }, 'bia')).st,
      Object.keys(JSON.parse(fs.readFileSync(GT.arquivo(dirE), 'utf8')).pegas).sort()], [200, 503, ['sis:mp:A-01-02-01', 'sis:rc:A-01-01-01|P1']], 'a fonte que não leu não apaga a pega');
    fs.writeFileSync(SEPF, bom);
    const EF = path.join(dirE, 'galpao-estoque.json'), bomE = fs.readFileSync(EF, 'utf8'); fs.writeFileSync(EF, '{ quebrado');
    x = await pedir('GET', '/emp/galpao-tarefas', null, 'ana');
    assert.deepStrictEqual(x.c.avisos.map((a) => a.replace(/: .*/, '')), ['as posições pra recontar não carregaram', 'os produtos pra ⚖️ pesar e medir não carregaram', 'a 🗃️ Caixa master pendente não carregou', 'a 🏷️ caixa master sem etiqueta não carregou', 'a 🏷️ peça sem etiqueta EAN não carregou'], 'a contagem ilegível: os cinco avisos, nunca "nenhuma" calado');
    fs.writeFileSync(EF, bomE);
    const TF = GT.arquivo(dirE); fs.writeFileSync(TF, '{ quebrado');
    x = await pedir('GET', '/emp/galpao-tarefas', null, 'ana');
    assert.deepStrictEqual([x.st, x.c.ok], [500, false], 'as tarefas ilegíveis: 500'); fs.unlinkSync(TF); }
  /* criar: só admin; a posição pelo cadastro (a etiqueta vale); a errada recusa */
  x = await pedir('POST', '/emp/galpao-tarefas-criar', { titulo: 'x', prioridade: 'verde' }, 'ana');
  assert.deepStrictEqual([x.st, x.c.erro], [403, 'só admin cria ou cancela tarefa']);
  x = await pedir('POST', '/emp/galpao-tarefas-criar', { titulo: 'subir', prioridade: 'vermelha', posicao: LOC.etiqueta || LOC.codigo, sku: 'p4', para: 'ana' }, 'chefe');
  assert.deepStrictEqual([x.st, x.c.tarefa.posicao, x.c.tarefa.sku, x.c.tarefa.para], [200, 'A-01-02-02', 'P4', 'ana'], 'a posição pela etiqueta: o código do cadastro');
  const idU = x.c.tarefa.id;
  for (const [pos, st, re] of [['Z-99-99-99', 400, /não está cadastrado/], ['???', 400, /./]]) {
    const y = await pedir('POST', '/emp/galpao-tarefas-criar', { titulo: 'x', prioridade: 'verde', posicao: pos }, 'chefe');
    assert.ok(y.st === st && re.test(y.c.erro), JSON.stringify([pos, y]));
  }
  assert.deepStrictEqual([(await pedir('POST', '/emp/galpao-tarefas-criar', 'ESTOURA', 'chefe')).st, (await pedir('GET', '/emp/galpao-tarefas-criar', null, 'chefe')).st, (await pedir('POST', '/emp/galpao-tarefas', {}, 'ana')).st], [400, 405, 405]);
  x = await pedir('POST', '/emp/galpao-tarefas-criar', { titulo: 'sem prioridade' }, 'chefe');
  assert.deepStrictEqual([x.st, /prioridade/.test(x.c.erro)], [400, true]);
  /* pegar / soltar / feito pela rota */
  assert.deepStrictEqual([(await pedir('POST', '/emp/galpao-tarefas-pegar', { id: idU }, 'bia')).st, (await pedir('POST', '/emp/galpao-tarefas-soltar', { id: idU }, 'bia')).st], [409, 403], 'a de outro');
  x = await pedir('POST', '/emp/galpao-tarefas-pegar', { id: 'sis:mp:A-01-02-01' }, 'bia');
  assert.deepStrictEqual([x.st, x.c.tarefa.estado], [200, 'minha'], 'a do sistema: a rota monta a lista de agora');
  assert.deepStrictEqual([(await pedir('POST', '/emp/galpao-tarefas-pegar', { id: 'sis:mp:B-99' }, 'bia')).st, (await pedir('POST', '/emp/galpao-tarefas-pegar', { id: 'sis:rc:B-99|X' }, 'bia')).st], [404, 404], 'a do sistema que não existe mais (as fontes leram: "já foi feita", não 503)');
  assert.strictEqual((await pedir('POST', '/emp/galpao-tarefas-soltar', { id: 'sis:mp:A-01-02-01' }, 'bia')).st, 200);
  /* o admin solta a de outro pela rota (e ela volta pra quem era) */
  x = await pedir('POST', '/emp/galpao-tarefas-soltar', { id: idU }, 'chefe');
  assert.deepStrictEqual([x.st, x.c.tarefa.estado, (await pedir('POST', '/emp/galpao-tarefas-pegar', { id: idU }, 'ana')).st], [200, 'livre', 200], 'o admin solta a da Ana');
  x = await pedir('POST', '/emp/galpao-tarefas-feito', { id: idU, bipe: 'A-01-01-01' }, 'ana');
  assert.deepStrictEqual([x.st, /não é a da tarefa/.test(x.c.erro)], [400, true], 'o bipe de outra posição: não marca');
  x = await pedir('POST', '/emp/galpao-tarefas-feito', { id: idU, bipe: 'Z-99-99-99' }, 'ana');
  assert.deepStrictEqual([x.st, /não está cadastrado — nada foi marcado/.test(x.c.erro)], [400, true], 'a etiqueta que não existe');
  x = await pedir('POST', '/emp/galpao-tarefas-feito', { id: idU, bipe: LOC.etiqueta || 'A-01-02-02' }, 'ana');
  assert.deepStrictEqual([x.st, x.c.tarefa.feita.quem, x.c.tarefa.feita.bipe], [200, 'ana', 'A-01-02-02'], 'a etiqueta da posição: feita');
  /* visto e as feitas (só admin, com ?feitas=1) */
  x = await pedir('POST', '/emp/galpao-tarefas-visto', {}, 'ana');
  assert.deepStrictEqual([x.st, typeof x.c.visto_em], [200, 'string']);
  assert.strictEqual((await pedir('GET', '/emp/galpao-tarefas?feitas=1', null, 'ana')).c.feitas, undefined, 'as feitas: só o admin');
  x = await pedir('GET', '/emp/galpao-tarefas?feitas=1', null, 'chefe');
  assert.deepStrictEqual([x.c.admin, x.c.feitas.map((t) => t.id)], [true, [idU]]);
  /* cancelar: só admin */
  const nova = (await pedir('POST', '/emp/galpao-tarefas-criar', { titulo: 'cancela', prioridade: 'verde' }, 'chefe')).c.tarefa.id;
  assert.deepStrictEqual([(await pedir('POST', '/emp/galpao-tarefas-cancelar', { id: nova }, 'ana')).st, (await pedir('POST', '/emp/galpao-tarefas-cancelar', { id: nova }, 'chefe')).st], [403, 200]);
  /* (Codex, revisão de 11/12 — item 7) a rota passa o recibo: o mesmo envio, a mesma tarefa */
  { const c = { titulo: 'recontar a A-01-02-02', prioridade: 'vermelha', para: 'ana', envio: 'tf-rota-0001' };
    const y1 = await pedir('POST', '/emp/galpao-tarefas-criar', c, 'chefe'), y2 = await pedir('POST', '/emp/galpao-tarefas-criar', c, 'chefe');
    assert.deepStrictEqual([y1.st, 'repetido' in y1.c, y2.st, y2.c.repetido, y2.c.tarefa.id], [200, false, 200, true, y1.c.tarefa.id], 'o mesmo envio pela rota: a mesma tarefa');
    const y3 = await pedir('POST', '/emp/galpao-tarefas-criar', Object.assign({}, c, { envio: 'x' }), 'chefe');
    assert.deepStrictEqual([y3.st, y3.c.erro], [400, 'envio inválido']); }

  /* ═══ G — (18/12, passo 8b1d2b) ⬇️ REPOR: a reposição com caixa pra descer vira tarefa (🔴 a urgente, 🟡 a abaixo do mínimo) ═══ */
  { let rep = null, quemPediu = null;
    const h2 = R.criar({ prefixo: '/emp', json, readBody: async (req) => req.corpo, validarSessao: (c) => { const m = /u=([A-Za-z]+)/.exec(c || ''); return m ? { nome: m[1] } : null; },
      souAdmin: (n) => n === 'chefe', CACHE_DIR: dirE, agora, ehDefeito: (e) => defeitos.has(e),
      reposicao: async (quem) => { quemPediu = quem; if (rep === 'ESTOURA') throw new Error('caiu'); return typeof rep === 'function' ? rep() : rep; } });
    const pedir2 = async (method, rota, corpo, quem) => { const res = {}; await h2({ headers: { cookie: 'u=' + quem }, corpo }, res, new URL('http://x' + rota), method); return { st: res.st, c: res.corpo }; };
    const R4 = (extra) => Object.assign({ sku: 'P4', nome: 'P4', casa: 'A-01-01-01', tem: 1, prioridade: 'vermelha', motivo: 'repor', urgente: true, descer: [{ posicao: 'A-01-02-01', lpn: null, pecas: 2 }, { posicao: 'A-01-02-01', lpn: null, pecas: 2 }], avisos: [] }, extra);
    const R8 = () => ({ sku: 'P8', casa: 'A-01-01-02', tem: 0, prioridade: 'amarela', motivo: 'repor', descer: [{ posicao: 'B-01-01-01', lpn: 'CXM-000001', pecas: 4 }], avisos: [] });
    const comRep = (lista, extra) => ({ st: 200, corpo: Object.assign({ ok: true, reposicoes: lista, avisos: [] }, extra) });
    const ID4 = 'sis:rp:A-01-01-01|P4', ID8 = 'sis:rp:A-01-01-02|P8';
    const achar = (y, id) => y.c.tarefas.find((t) => t.id === id);
    tick();
    rep = comRep([R4(), R8(),
      { sku: 'P7', casa: 'A-01-02-01', tem: 0, prioridade: null, motivo: 'sem_reserva', descer: [], avisos: ['nenhuma caixa do produto na reserva'] },
      { sku: 'P6', casa: 'A-01-02-02', tem: 0, prioridade: 'amarela', motivo: 'repor', descer: [{ posicao: 'B-01-01-02', lpn: null, pecas: 1 }], avisos: [] }]);
    const nasceu1 = new Date(relogio).toISOString();
    let y = await pedir2('GET', '/emp/galpao-tarefas', null, 'ana');
    const rp = y.c.tarefas.filter((t) => t.id.indexOf('sis:rp:') === 0);
    assert.deepStrictEqual([y.st, quemPediu, y.c.avisos, rp.map((t) => [t.id, t.prioridade, t.titulo, t.posicao, t.sku, t.link])], [200, 'ana', [], [
      [ID4, 'vermelha', 'Repor P4 na A-01-01-01 (2 caixas)', 'A-01-01-01', 'P4', '/emp/localizacao-repor?sku=P4'],
      [ID8, 'amarela', 'Repor P8 na A-01-01-02 (1 caixa)', 'A-01-01-02', 'P8', '/emp/localizacao-repor?sku=P8']]],
      'a 🔴 e a 🟡 com caixa pra descer; a sem caixa não é tarefa; a casa na área de defeito fica fora');
    { const i = y.c.tarefas.findIndex((t) => t.id === ID4);
      assert.ok(y.c.tarefas.slice(0, i).every((t) => t.prioridade === 'vermelha') && y.c.tarefas.slice(i + 1).every((t) => t.prioridade !== 'vermelha' || t.estado !== 'livre'), 'com as 🔴, antes das 🟡'); }
    assert.deepStrictEqual([rp[0].detalhe, rp[1].detalhe, rp[0].tipo], ['na hora — os pedidos de agora precisam de mais do que a casa tem: desça de A-01-02-01 e abra na casa (a ⬇️ Reposição)',
      'a casa está abaixo do mínimo: desça de B-01-01-01 e abra na casa (a ⬇️ Reposição)', 'repor']);
    /* (o Codex, #1396) sem data própria: nasce quando a lista a vê (e fica nessa data enquanto ela existir) */
    assert.deepStrictEqual([rp[0].criada_em, rp[1].criada_em], [nasceu1, nasceu1], 'nasce quando a lista a vê');
    tick();
    assert.deepStrictEqual([achar(await pedir2('GET', '/emp/galpao-tarefas', null, 'bia'), ID4).criada_em], [nasceu1], 'a mesma vez: a mesma data');
    /* o sinal das novas: a Ana abriu a lista; a reposição que aparece DEPOIS acende (a casa que a separação esvaziou não deixa data no estoque) */
    assert.strictEqual((await pedir2('POST', '/emp/galpao-tarefas-visto', {}, 'ana')).st, 200);
    tick();
    assert.strictEqual((await pedir2('GET', '/emp/galpao-tarefas', null, 'ana')).c.novas, 0, 'nada novo depois do visto');
    tick();
    const R9 = { sku: 'P9', casa: 'A-01-02-02', tem: 0, prioridade: 'amarela', motivo: 'repor', descer: [{ posicao: 'B-01-01-01', lpn: null, pecas: 3 }], avisos: [] };
    defeitos.delete('A-01-02-02');
    rep = comRep([R4(), R8(), R9]);
    y = await pedir2('GET', '/emp/galpao-tarefas', null, 'ana');
    assert.deepStrictEqual([y.c.novas, achar(y, 'sis:rp:A-01-02-02|P9').criada_em], [1, new Date(relogio).toISOString()], 'a reposição nova acende o sinal');
    defeitos.add('A-01-02-02');
    /* pegar a reposição; a casa coberta (some) e depois precisa de novo: é OUTRA vez dela — a pega de antes não vale, nasce de novo */
    rep = comRep([R4(), R8()]);
    y = await pedir2('POST', '/emp/galpao-tarefas-pegar', { id: ID4 }, 'bia');
    assert.deepStrictEqual([y.st, y.c.tarefa.estado], [200, 'minha']);
    assert.strictEqual(achar(await pedir2('GET', '/emp/galpao-tarefas', null, 'bia'), ID4).estado, 'minha');
    tick(); rep = comRep([R8()]);
    assert.strictEqual((await pedir2('POST', '/emp/galpao-tarefas-pegar', { id: ID4 }, 'bia')).st, 404, 'a casa coberta: "já foi feita" (404: a fonte leu, não é "não sei")');
    assert.ok(!(await pedir2('GET', '/emp/galpao-tarefas', null, 'ana')).c.tarefas.some((t) => t.id === ID4));
    tick(); rep = comRep([R4(), R8()]);
    y = await pedir2('GET', '/emp/galpao-tarefas', null, 'bia');
    assert.deepStrictEqual([achar(y, ID4).estado, achar(y, ID4).criada_em, achar(y, ID8).criada_em], ['livre', new Date(relogio).toISOString(), nasceu1], 'voltou: outra vez dela (a pega de antes não vale); a P8, que não sumiu, fica na data dela');
    /* (o Codex, #1396) a conta pela metade: os avisos dela vêm junto; o que deu aparece; a que falta não é "feita" (a pega e a data ficam) */
    const nasceu4 = achar(y, ID4).criada_em;
    assert.strictEqual((await pedir2('POST', '/emp/galpao-tarefas-pegar', { id: ID4 }, 'bia')).st, 200);
    tick();
    rep = comRep([R8()], { avisos: ['o giro da GOOD Import não leu (x): as casas dela ficam de fora', 'a fila do checkout não leu (y): a urgência não se sabe — só o mínimo vale'], medidas_erro: 'as medidas das posições não leram' });
    y = await pedir2('GET', '/emp/galpao-tarefas', null, 'ana');
    assert.deepStrictEqual([y.c.avisos, !!achar(y, ID8), !!achar(y, ID4)], [['a ⬇️ reposição: o giro da GOOD Import não leu (x): as casas dela ficam de fora',
      'a ⬇️ reposição: a fila do checkout não leu (y): a urgência não se sabe — só o mínimo vale', 'a ⬇️ reposição: as medidas das posições não leram'], true, false], 'os avisos da conta vêm junto');
    assert.deepStrictEqual([(await pedir2('POST', '/emp/galpao-tarefas-pegar', { id: ID4 }, 'ana')).st, (await pedir2('POST', '/emp/galpao-tarefas-pegar', { id: ID8 }, 'ana')).st], [503, 200], 'a que falta na conta pela metade: "não sei"');
    assert.strictEqual((await pedir2('POST', '/emp/galpao-tarefas-soltar', { id: ID8 }, 'ana')).st, 200);
    tick(); rep = comRep([R4(), R8()], { medidas_erro: 'as medidas das posições não leram' });
    y = await pedir2('GET', '/emp/galpao-tarefas', null, 'bia');
    assert.deepStrictEqual([y.c.avisos, achar(y, ID4).estado, achar(y, ID4).criada_em], [['a ⬇️ reposição: as medidas das posições não leram'], 'minha', nasceu4], 'voltou inteira: a pega e a data ficaram');
    tick(); rep = comRep([R8()], { medidas_erro: 'as medidas das posições não leram' });
    assert.strictEqual((await pedir2('POST', '/emp/galpao-tarefas-pegar', { id: ID4 }, 'bia')).st, 503, 'só as medidas faltando: também "não sei"');
    /* (o Codex, #1396) a lista lenta, lida ANTES: não apaga o nascimento que outra acabou de gravar, nem faz nascer de novo a que sumiu */
    { let solta;
      tick(); rep = () => new Promise((r) => { solta = r; });
      const lenta = pedir2('GET', '/emp/galpao-tarefas', null, 'ana');   /* (vai chegar sem a P4) */
      await new Promise((r) => setImmediate(r));
      tick(); rep = comRep([R4(), R8()]);
      assert.strictEqual(achar(await pedir2('GET', '/emp/galpao-tarefas', null, 'bia'), ID4).criada_em, nasceu4, 'ela nunca saiu (a conta pela metade não disse que foi feita)');
      tick(); rep = comRep([R8()]);
      await pedir2('GET', '/emp/galpao-tarefas', null, 'bia');   /* sumiu (a casa coberta) */
      tick(); rep = comRep([R4(), R8()]);
      assert.strictEqual(achar(await pedir2('GET', '/emp/galpao-tarefas', null, 'bia'), ID4).criada_em, new Date(relogio).toISOString(), 'voltou: nasce de novo');
      const nasceu5 = new Date(relogio).toISOString();
      tick();
      solta(comRep([R8()]));   /* a lenta chega agora, sem a P4 — mas começou ANTES de ela nascer de novo */
      await lenta;
      tick(); rep = comRep([R4(), R8()]);
      assert.strictEqual(achar(await pedir2('GET', '/emp/galpao-tarefas', null, 'bia'), ID4).criada_em, nasceu5, 'a lenta não apagou o nascimento');
      /* a lenta que viu a P4 antes de ela sumir não a faz nascer de novo */
      tick(); rep = () => new Promise((r) => { solta = r; });
      const lenta2 = pedir2('GET', '/emp/galpao-tarefas', null, 'ana');
      await new Promise((r) => setImmediate(r));
      tick(); rep = comRep([R8()]);
      await pedir2('GET', '/emp/galpao-tarefas', null, 'bia');   /* sumiu */
      tick();
      solta(comRep([R4(), R8()]));
      y = await lenta2;
      assert.strictEqual(achar(y, ID4).criada_em, null, 'a lenta mostra a que viu, sem nascer de novo');
      tick(); rep = comRep([R8()]);
      await pedir2('GET', '/emp/galpao-tarefas', null, 'bia');
      const d = JSON.parse(fs.readFileSync(GT.arquivo(dirE), 'utf8'));
      assert.deepStrictEqual([ID4 in d.nascidas, typeof d.sumidas[ID4]], [false, 'string'], 'a que sumiu fica lembrada, sem nascimento');
      /* pegar a que voltou ANTES de a lista vê-la: nasce na pega (a pega é desta vez dela) */
      tick(); rep = comRep([R4(), R8()]);
      assert.strictEqual((await pedir2('POST', '/emp/galpao-tarefas-pegar', { id: ID4 }, 'bia')).st, 200);
      tick();
      y = await pedir2('GET', '/emp/galpao-tarefas', null, 'bia');
      assert.deepStrictEqual([achar(y, ID4).estado, achar(y, ID4).criada_em], ['minha', new Date(relogio - 1000).toISOString()], 'pegou antes de a lista ver: é dele');
      tick(); rep = comRep([R8()]);
      await pedir2('GET', '/emp/galpao-tarefas', null, 'bia');
      relogio += 2 * 3600000; rep = comRep([R8()]);
      await pedir2('GET', '/emp/galpao-tarefas', null, 'bia');
      assert.strictEqual(ID4 in JSON.parse(fs.readFileSync(GT.arquivo(dirE), 'utf8')).sumidas, false, 'a lembrança da que sumiu passa (uma hora)');
      /* (o Codex, #1396) a pega recusada (404: sumiu) grava o fim dela — a volta, antes de uma lista ver que sumiu, é outra vez */
      tick(); rep = comRep([R4(), R8()]);
      await pedir2('GET', '/emp/galpao-tarefas', null, 'bia');
      assert.strictEqual((await pedir2('POST', '/emp/galpao-tarefas-pegar', { id: ID4 }, 'bia')).st, 200);
      tick(); rep = comRep([R8()]);
      assert.strictEqual((await pedir2('POST', '/emp/galpao-tarefas-pegar', { id: ID4 }, 'ana')).st, 404);
      tick(); rep = comRep([R4(), R8()]);
      y = await pedir2('GET', '/emp/galpao-tarefas', null, 'ana');
      assert.deepStrictEqual([achar(y, ID4).estado, achar(y, ID4).criada_em], ['livre', new Date(relogio).toISOString()], 'a pega recusada gravou que ela sumiu');
      /* (o Codex, #1396) a pega lenta, com a lista lida ANTES: não tira a pega que outro fez depois, nem acaba a vez que outro viu */
      const nasceu6 = achar(y, ID4).criada_em;
      tick(); rep = () => new Promise((r) => { solta = r; });
      const pegaLenta = pedir2('POST', '/emp/galpao-tarefas-pegar', { id: ID8 }, 'ana');
      await new Promise((r) => setImmediate(r));
      tick(); rep = comRep([R4(), R8()]);
      await pedir2('GET', '/emp/galpao-tarefas', null, 'bia');
      assert.strictEqual((await pedir2('POST', '/emp/galpao-tarefas-pegar', { id: ID4 }, 'bia')).st, 200);
      tick();
      solta(comRep([R8()]));   /* (a lenta não viu a P4) */
      assert.strictEqual((await pegaLenta).st, 200);
      tick();
      y = await pedir2('GET', '/emp/galpao-tarefas', null, 'bia');
      assert.deepStrictEqual([achar(y, ID4).estado, achar(y, ID4).criada_em], ['minha', nasceu6], 'a pega da Bia e a vez ficaram');
      assert.strictEqual((await pedir2('POST', '/emp/galpao-tarefas-soltar', { id: ID8 }, 'ana')).st, 200); }
    /* o nascimento que não grava: o aviso (o sinal pode acender de novo) — a lista sai */
    { const tmpT = GT.arquivo(dirE) + '.tmp-' + process.pid;
      tick(); rep = comRep([R4(), R8()]);
      fs.mkdirSync(tmpT);
      y = await pedir2('GET', '/emp/galpao-tarefas', null, 'ana');
      fs.rmdirSync(tmpT);
      assert.deepStrictEqual([y.st, y.c.avisos, !!achar(y, ID4)], [200, ['não consegui gravar quando as tarefas do sistema apareceram: o sinal das novas pode acender de novo'], true]); }
    assert.deepStrictEqual((await pedir2('GET', '/emp/galpao-tarefas', null, 'ana')).c.avisos, [], 'gravou na próxima');
    /* a conta que não lê (a vizinha fora, ou o erro): o aviso — as outras tarefas continuam; pegar a reposição: "não sei" (503) */
    rep = { st: 502, corpo: { ok: false, erro: 'sem a resposta da GOOD Import (x): as casas são escolhidas com as duas empresas — sem ela, nenhuma reposição é proposta' } };
    y = await pedir2('GET', '/emp/galpao-tarefas', null, 'ana');
    assert.deepStrictEqual([y.st, y.c.avisos, y.c.tarefas.some((t) => t.id.indexOf('sis:rp:') === 0), y.c.tarefas.some((t) => t.id.indexOf('sis:mp:') === 0)],
      [200, ['a ⬇️ reposição não carregou: sem a resposta da GOOD Import (x): as casas são escolhidas com as duas empresas — sem ela, nenhuma reposição é proposta'], false, true]);
    assert.strictEqual((await pedir2('POST', '/emp/galpao-tarefas-pegar', { id: ID4 }, 'ana')).st, 503, 'a fonte que não leu: "não sei"');
    assert.ok(ID4 in JSON.parse(fs.readFileSync(GT.arquivo(dirE), 'utf8')).nascidas, 'a fonte que não leu não apaga o nascimento');
    rep = 'ESTOURA';
    assert.deepStrictEqual((await pedir2('GET', '/emp/galpao-tarefas', null, 'ana')).c.avisos, ['a ⬇️ reposição não carregou: caiu']);
    rep = { st: 200, corpo: { ok: true } };
    assert.deepStrictEqual((await pedir2('GET', '/emp/galpao-tarefas', null, 'ana')).c.avisos, ['a ⬇️ reposição não carregou: erro desconhecido'], 'a resposta sem a lista');
    /* sem a conta ligada (a rota montada sem ela): nada de reposição, sem aviso */
    assert.ok(!(await pedir('GET', '/emp/galpao-tarefas', null, 'ana')).c.tarefas.some((t) => t.id.indexOf('sis:rp:') === 0)); }

  /* ═══ H — (18/12, passo 8b2b2) 🧩 JUNTAR: a juntada que libera espaço vira tarefa 🟢 (a conta guardada do Mapeamento) ═══ */
  { const dirH = path.join(tmp, 'emp-h'); fs.mkdirSync(dirH);
    let jt = null, chamou = 0;
    const h3 = R.criar({ prefixo: '/emp', json, readBody: async (req) => req.corpo, validarSessao: (c) => { const m = /u=([A-Za-z]+)/.exec(c || ''); return m ? { nome: m[1] } : null; },
      souAdmin: (n) => n === 'chefe', CACHE_DIR: dirH, agora, ehDefeito: (e) => defeitos.has(e),
      juntar: async () => { chamou++; if (jt === 'ESTOURA') throw new Error('caiu'); return typeof jt === 'function' ? jt() : jt; } });
    const pedir3 = async (method, rota, corpo, quem) => { const res = {}; await h3({ headers: { cookie: 'u=' + quem }, corpo }, res, new URL('http://x' + rota), method); return { st: res.st, c: res.corpo }; };
    const PC = { empresa: 'emp', sku: 'LUM', tipo: 'pra_casa', de: 'C-07-03-01', para: 'A-01-01-01', qtd: 3, libera: true, do_alto: true, para_tem: 2, para_cabem: 20 };
    const RS = { empresa: 'emp', sku: 'DISCO', tipo: 'reserva', de: 'D-01-02-01', para: 'D-01-03-01', qtd: 10, caixas: 1, libera: true, do_alto: false, para_tem: 3, para_cabem: 20 };
    const PB = { empresa: 'emp', sku: 'FITA', tipo: 'pra_casa', de: 'B-02-01-01', para: 'A-01-01-02', qtd: 1, libera: false, do_alto: false, para_tem: 0, para_cabem: 10 };
    const com = (ps, extra) => Object.assign({ st: 200, corpo: Object.assign({ ok: true, propostas: ps, resumo: {}, avisos: [] }, extra || {}) }, { calculado_em: new Date(relogio).toISOString() });
    const IDPC = 'sis:jt:C-07-03-01|LUM', IDRS = 'sis:jt:D-01-02-01|DISCO', IDPB = 'sis:jt:B-02-01-01|FITA';
    const achar = (y, id) => y.c.tarefas.find((t) => t.id === id);
    tick();
    jt = com([PC, RS, PB, Object.assign({}, PB, { de: 'K-01-01-01', sku: 'X' }), Object.assign({}, PB, { para: 'K-01-01-02', sku: 'Y' }), Object.assign({}, PB, { tipo: 'outra', sku: 'Z' }), Object.assign({}, PB, { qtd: 0, sku: 'W' }), null]);
    defeitos.add('K-01-01-01'); defeitos.add('K-01-01-02');
    const nasceu = new Date(relogio).toISOString();
    let y = await pedir3('GET', '/emp/galpao-tarefas', null, 'ana');
    const jts = y.c.tarefas.filter((t) => t.id.indexOf('sis:jt:') === 0);
    assert.deepStrictEqual([y.st, y.c.avisos, jts.map((t) => [t.id, t.prioridade, t.tipo, t.titulo, t.detalhe, t.posicao, t.sku, t.link, t.criada_em])], [200, [], [
      [IDPB, 'verde', 'juntar', 'Juntar FITA: 1 peça solta da B-02-01-01 pra a casa A-01-01-02', 'a peça solta vai pra casa — leve com o ➡️ Mover no 📍 Mapeamento', 'B-02-01-01', 'FITA', '/emp/localizacao?pos=B-02-01-01', nasceu],
      [IDPC, 'verde', 'juntar', 'Juntar LUM: 3 peças soltas da C-07-03-01 pra a casa A-01-01-01', 'a C-07-03-01 fica livre e tira a peça solta do alto — leve com o ➡️ Mover no 📍 Mapeamento', 'C-07-03-01', 'LUM', '/emp/localizacao?pos=C-07-03-01', nasceu],
      [IDRS, 'verde', 'juntar', 'Juntar DISCO: 1 caixa da D-01-02-01 pra D-01-03-01', 'a D-01-02-01 fica livre — leve com o ➡️ Mover no 📍 Mapeamento', 'D-01-02-01', 'DISCO', '/emp/localizacao?pos=D-01-02-01', nasceu]].sort((a, b) => (a[0] < b[0] ? -1 : 1))
      .sort((a, b) => y.c.tarefas.findIndex((t) => t.id === a[0]) - y.c.tarefas.findIndex((t) => t.id === b[0]))], 'as juntadas: 🟢, uma por posição de origem; a área de defeito (origem ou destino), o tipo estranho e a sem peça fora');
    defeitos.delete('K-01-01-01'); defeitos.delete('K-01-01-02');
    assert.strictEqual(chamou, 1);
    /* a feita some e volta como outra vez (a mesma regra da reposição): a pega de antes não vale */
    assert.strictEqual((await pedir3('POST', '/emp/galpao-tarefas-pegar', { id: IDRS }, 'bia')).st, 200);
    tick(); jt = com([PC, PB]);
    assert.strictEqual(achar(await pedir3('GET', '/emp/galpao-tarefas', null, 'bia'), IDRS), undefined, 'feita: some');
    tick(); jt = com([PC, RS, PB]);
    y = await pedir3('GET', '/emp/galpao-tarefas', null, 'bia');
    assert.deepStrictEqual([achar(y, IDRS).estado, achar(y, IDRS).criada_em], ['livre', new Date(relogio).toISOString()], 'voltou: outra vez');
    /* (a conta GUARDADA) a lista que usa a conta feita ANTES de a juntada sumir não a faz nascer de novo — a leitura vale da hora da conta */
    tick(); jt = com([PC, PB]);
    const semRS = jt;
    await pedir3('GET', '/emp/galpao-tarefas', null, 'bia');   /* sumiu (a conta de agora) */
    const antiga = Object.assign({}, com([PC, RS, PB]), { calculado_em: new Date(relogio - 30000).toISOString() });
    tick(); jt = antiga;
    y = await pedir3('GET', '/emp/galpao-tarefas', null, 'bia');
    assert.deepStrictEqual([!!achar(y, IDRS), achar(y, IDRS) && achar(y, IDRS).criada_em], [true, null], 'a conta guardada de antes mostra a que viu, sem nascer de novo');
    tick(); jt = semRS;
    /* a conta pela metade: os avisos dela, e a que falta não é feita (pegar: "não sei") */
    tick(); jt = com([PC], { avisos: ['o giro da GOOD Import não leu (x): as casas dela ficam de fora'], medidas_erro: 'as medidas das posições não leram' });
    y = await pedir3('GET', '/emp/galpao-tarefas', null, 'bia');
    assert.deepStrictEqual(y.c.avisos, ['o 🧩 juntar: o giro da GOOD Import não leu (x): as casas dela ficam de fora', 'o 🧩 juntar: as medidas das posições não leram']);
    assert.deepStrictEqual([(await pedir3('POST', '/emp/galpao-tarefas-pegar', { id: IDPB }, 'bia')).st, (await pedir3('POST', '/emp/galpao-tarefas-pegar', { id: IDPC }, 'bia')).st], [503, 200], 'a que falta: "não sei"');
    /* a que não carrega: o aviso; a que estoura; a resposta sem a lista */
    jt = { st: 502, corpo: { ok: false, erro: 'sem a resposta da GOOD Import (x)' } };
    assert.deepStrictEqual((await pedir3('GET', '/emp/galpao-tarefas', null, 'ana')).c.avisos, ['o 🧩 juntar não carregou: sem a resposta da GOOD Import (x)']);
    assert.strictEqual((await pedir3('POST', '/emp/galpao-tarefas-pegar', { id: IDPC }, 'ana')).st, 503);
    jt = 'ESTOURA';
    assert.deepStrictEqual((await pedir3('GET', '/emp/galpao-tarefas', null, 'ana')).c.avisos, ['o 🧩 juntar não carregou: caiu']);
    jt = { st: 200, corpo: { ok: true } };
    assert.deepStrictEqual((await pedir3('GET', '/emp/galpao-tarefas', null, 'ana')).c.avisos, ['o 🧩 juntar não carregou: erro desconhecido']);
    /* a conta sem a hora (calculado_em): a leitura é a da lista */
    jt = Object.assign({}, com([PC]), { calculado_em: undefined });
    assert.strictEqual((await pedir3('GET', '/emp/galpao-tarefas', null, 'ana')).st, 200);
    assert.deepStrictEqual(GT.NASCE_NA_LISTA, ['rp', 'jt', 'cc', 'pm', 'mm', 'cv']);   /* (19/12, 8b4b: a 🔢 contagem cíclica também nasce na lista) */
    /* (o Codex, #1403) a hora velha da conta guardada do juntar é SÓ das juntadas: a reposição (conta de agora) que some e volta dentro
       dos 2 minutos da guardada é outra vez dela (livre, data nova) */
    { const dirH2 = path.join(tmp, 'emp-h2'); fs.mkdirSync(dirH2);
      let rep = null;
      const velha = new Date(relogio - 60000).toISOString();
      const h4 = R.criar({ prefixo: '/emp', json, readBody: async (req) => req.corpo, validarSessao: (c) => { const m = /u=([A-Za-z]+)/.exec(c || ''); return m ? { nome: m[1] } : null; },
        souAdmin: (n) => n === 'chefe', CACHE_DIR: dirH2, agora, ehDefeito: (e) => defeitos.has(e),
        reposicao: async () => rep, juntar: async () => ({ st: 200, corpo: { ok: true, propostas: [PC], avisos: [] }, calculado_em: velha }) });
      const pedir4 = async (method, rota, corpo, quem) => { const res = {}; await h4({ headers: { cookie: 'u=' + quem }, corpo }, res, new URL('http://x' + rota), method); return { st: res.st, c: res.corpo }; };
      const P4 = { sku: 'P4', casa: 'A-01-01-01', tem: 1, prioridade: 'amarela', motivo: 'repor', descer: [{ posicao: 'A-01-02-01', lpn: null, pecas: 2 }], avisos: [] };
      const ID4 = 'sis:rp:A-01-01-01|P4';
      const comRep = (l) => ({ st: 200, corpo: { ok: true, reposicoes: l, avisos: [] } });
      tick(); rep = comRep([P4]);
      let z = await pedir4('GET', '/emp/galpao-tarefas', null, 'bia');
      assert.ok(z.c.tarefas.some((t) => t.id === ID4) && z.c.tarefas.some((t) => t.id === IDPC));
      assert.strictEqual((await pedir4('POST', '/emp/galpao-tarefas-pegar', { id: ID4 }, 'bia')).st, 200);
      tick(); rep = comRep([]);
      await pedir4('GET', '/emp/galpao-tarefas', null, 'bia');   /* a casa coberta: a reposição some */
      tick(); rep = comRep([P4]);
      z = await pedir4('GET', '/emp/galpao-tarefas', null, 'ana');
      const t4 = z.c.tarefas.find((t) => t.id === ID4);
      assert.deepStrictEqual([t4.estado, t4.criada_em, z.c.novas > 0], ['livre', new Date(relogio).toISOString(), true], 'a reposição que voltou: outra vez (a hora velha do juntar não a segura)');
      assert.strictEqual(z.c.tarefas.find((t) => t.id === IDPC).criada_em !== null, true, 'a juntada segue'); } }

  _fim = true;
  console.log('ok — 📋 as tarefas do estoquista (passo 8): a fila única (o admin cria 🔴🟡🟢, o sistema só 🟡🟢), pegar/soltar/feito (a com posição pelo bipe dela), o sinal das novas, o "não tem aqui" sem recontagem, as rotas com a área de defeito fora e a fonte ilegível como aviso; (18/12) a ⬇️ reposição como tarefa — 🔴 a urgente, 🟡 a abaixo do mínimo, nascida quando a lista a vê (a lenta não apaga nem refaz), os avisos da conta junto');
})().catch((e) => { console.error(e); process.exit(1); });
