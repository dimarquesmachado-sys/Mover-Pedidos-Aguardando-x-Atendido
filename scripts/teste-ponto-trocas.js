'use strict';
/* 15/12/2026 — A TROCA DE FOLGAS ENTRE OS FUNCIONÁRIOS (documentos do dono: "FUNCIONAMENTO COMPLETO DA TROCA AUTOMATIZADA DE
   FOLGAS" e "ALTERAÇÃO DOS REQUISITOS"), pelo código de PRODUÇÃO: a peça ponto/ponto-trocas.js com a escala de verdade
   (ponto/ponto-escala-5x2.js, o documento da 5x2) e o relógio e os registros de mentira; depois o ponto/index.js inteiro com o
   Supabase de mentira (as rotas, quem é quem, e a apuração seguindo a troca). Os 38 testes da seção 19 do documento. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ponto-trocas-'));
process.env.PONTO_DATA_DIR = TMP;
process.env.PONTO_ADMIN_TOKEN = 'admin-teste-trocas';
process.env.PONTO_SESSION_SECRET = 'segredo-trocas';
process.env.PONTO_SUPABASE_URL = 'https://ponto.supabase.teste';
process.env.PONTO_SUPABASE_SERVICE_KEY = 'k';

const E = require('../ponto/ponto-escala-5x2');
const PT = require('../ponto/ponto-trocas');
const SP = (d, h) => Date.parse(d + 'T' + h + ':00-03:00');

let n = 0;
function montar(o) {
  const dir = path.join(TMP, 'm' + (n++)); fs.mkdirSync(dir);
  const esc = E.criar({ arquivo: path.join(dir, 'escala.json'), historico: path.join(dir, 'hist.jsonl') });
  const R = { batidas: [], lancamentos: [], falha: false };
  const relogio = { t: (o && o.agora) || SP('2026-12-15', '10:00') };
  const tr = PT.criar({ arquivo: path.join(dir, 'trocas.json'), escala: esc, agora: () => relogio.t,
    registros: async (nomes, datas) => { if (R.falha) throw new Error('sem conexão'); const ok = (x) => nomes.some((nn) => E.chaveNome(nn) === E.chaveNome(x.nome)) && datas.includes(x.data); return { batidas: R.batidas.filter(ok), lancamentos: R.lancamentos.filter(ok) }; } });
  esc.usarTrocas(() => tr.efetivadas());
  return { esc, tr, R, relogio, dir, tipo: (nome, d) => { const p = esc.programa(nome, d); return p ? p.tipo : null; } };
}

(async () => {
  /* ═══ 1, 2 — a troca regular de Adriano e Lucas (o exemplo do documento: qui 07/01 e sáb 09/01/2027) ═══ */
  {
    const M = montar();
    assert.deepStrictEqual([M.tipo('Adriano', '2027-01-07'), M.tipo('Adriano', '2027-01-09'), M.tipo('Lucas', '2027-01-07'), M.tipo('Lucas', '2027-01-09')], ['trabalho', 'folga', 'folga', 'trabalho'], 'a escala do exemplo');
    const op = await M.tr.opcoes('Adriano Souza', '2027-01-07');
    assert.deepStrictEqual([op.ok, op.candidatos.map((c) => [c.nome, c.folga_atual, c.nova_folga])], [true, [['Lucas', '2027-01-09', '2027-01-07']]], '1: só o Lucas é elegível, com a prévia');
    const s = await M.tr.solicitar('Adriano Souza', '2027-01-07', 'Lucas', 'consulta');
    assert.ok(s.ok && s.solicitacao.status === 'pendente', '1: solicitação pendente');
    /* 6/responsabilidade: pendente NÃO muda nada */
    assert.deepStrictEqual([M.tipo('Adriano', '2027-01-07'), M.tipo('Lucas', '2027-01-07')], ['trabalho', 'folga'], 'pendente: a escala original vale');
    /* ninguém aceita pelo outro */
    const ygor = await M.tr.responder('Ygor Reis', s.solicitacao.id, true);
    assert.ok(!ygor.ok && /não é pra você/.test(ygor.erro), 'quem não foi convidado não aceita');
    const autoAceite = await M.tr.responder('Adriano Souza', s.solicitacao.id, true);
    assert.ok(!autoAceite.ok, 'o solicitante não aceita a própria');
    const a = await M.tr.responder('Lucas Lima', s.solicitacao.id, true);
    assert.ok(a.ok && a.efetivada && /TROCA REALIZADA COM SUCESSO/.test(a.mensagem), '2: aceite efetiva');
    assert.deepStrictEqual([M.tipo('Adriano', '2027-01-07'), M.tipo('Adriano', '2027-01-09'), M.tipo('Lucas', '2027-01-07'), M.tipo('Lucas', '2027-01-09')], ['folga', 'trabalho', 'trabalho', 'folga'], '2: as quatro mudanças');
    const pA = M.esc.programa('Adriano', '2027-01-07'), pL = M.esc.programa('Lucas', '2027-01-07');
    assert.deepStrictEqual([pA.cor, pA.troca.com, pL.cor, pL.troca.com, pL.esperado_min], ['verde', 'Lucas', 'branco', 'Adriano', 504], '17: a cor do dia continua (verde/branco) com a marca da troca');
    /* 28 — o rodízio das semanas seguintes não muda */
    for (const d of ['2027-01-13', '2027-01-14', '2027-01-16', '2027-01-20', '2027-01-21', '2027-01-23']) assert.strictEqual(M.esc.programa('Adriano', d).tipo, M.esc.programaBase('Adriano', d).tipo, '28: ' + d + ' igual ao rodízio');
    assert.strictEqual(M.esc.programaBase('Adriano', '2027-01-07').tipo, 'trabalho', '12: a escala ORIGINAL fica preservada');
    /* 20 — o clique duplicado não refaz */
    const de2 = await M.tr.responder('Lucas Lima', s.solicitacao.id, true);
    assert.ok(de2.ok && de2.repetida, '20: o 2º clique devolve o mesmo, sem duplicar');
    assert.strictEqual(M.tr.efetivadas().length, 1, '20: uma troca só');
    /* 21 — ninguém desfaz sozinho */
    const canc = await M.tr.cancelar('Adriano', s.solicitacao.id);
    assert.ok(!canc.ok && /reversão/.test(canc.erro), '21: cancelar depois do aceite é recusado');
    /* 23 — o calendário individual (próximos dias) mostra a troca */
    const dias = M.tr.proximosDias('Adriano', '2027-01-04', 7);
    assert.deepStrictEqual(dias.filter((x) => x.troca).map((x) => [x.data, x.tipo]), [['2027-01-07', 'folga'], ['2027-01-09', 'trabalho']], '23: o calendário do funcionário');
    /* 24 — o calendário geral */
    const cal = M.esc.calendario('2027-01-07', '2027-01-07')[0].por;
    assert.deepStrictEqual([cal.Adriano.tipo, cal.Lucas.tipo, cal.Ygor.tipo], ['folga', 'trabalho', 'trabalho'], '24: o calendário geral');
    /* 29 — o histórico */
    const h = (await M.tr.lista({})).find((x) => x.id === s.solicitacao.id);
    assert.deepStrictEqual(h.historico.map((x) => x.evento), ['solicitada', 'aceita', 'efetivada'], '29: o histórico');
    assert.ok(h.versao_regras && h.autorizacao && h.escala_original && h.escala_original.Adriano['2027-01-07'].tipo === 'trabalho', '15: versão das regras, autorização e a escala de antes');
    /* 22 — a reversão com os dois de acordo */
    const rv = await M.tr.pedirReversao('Lucas', s.solicitacao.id);
    assert.ok(rv.ok && rv.solicitacao.tipo === 'reversao', '22: reversão pedida');
    assert.strictEqual(M.tipo('Adriano', '2027-01-07'), 'folga', '22: até o outro aceitar, a troca vale');
    const rva = await M.tr.responder('Adriano', rv.solicitacao.id, true);
    assert.ok(rva.ok && rva.efetivada, '22: o outro aceita');
    assert.deepStrictEqual([M.tipo('Adriano', '2027-01-07'), M.tipo('Lucas', '2027-01-07')], ['trabalho', 'folga'], '22: a escala volta');
    assert.strictEqual((await M.tr.lista({ status: 'revertida' })).length, 1, '22: a troca fica como revertida no histórico');
  }

  /* ═══ 3, 4, 5 — recusa, cancelamento, expiração ═══ */
  {
    const M = montar();
    const s = await M.tr.solicitar('Adriano', '2027-01-07', 'Lucas');
    const r = await M.tr.responder('Lucas', s.solicitacao.id, false);
    assert.ok(r.ok && r.solicitacao.status === 'recusada' && M.tipo('Adriano', '2027-01-07') === 'trabalho', '3: recusa — a escala original vale');
    const s2 = await M.tr.solicitar('Adriano', '2027-01-07', 'Lucas');
    const c = await M.tr.cancelar('Adriano', s2.solicitacao.id);
    assert.ok(c.ok && c.solicitacao.status === 'cancelada', '4: cancelada antes do aceite');
    assert.ok(!(await M.tr.cancelar('Lucas', s2.solicitacao.id)).ok, 'só quem pediu cancela');
    const s3 = await M.tr.solicitar('Adriano', '2027-01-07', 'Lucas');
    M.relogio.t = SP('2027-01-07', '08:00');
    const l = await M.tr.lista({});
    assert.strictEqual(l.find((x) => x.id === s3.solicitacao.id).status, 'expirada', '5: sem resposta até o início da jornada: expirada');
    const tarde = await M.tr.responder('Lucas', s3.solicitacao.id, true);
    assert.ok(!tarde.ok && M.tipo('Adriano', '2027-01-07') === 'trabalho', '5: expirada não efetiva');
  }

  /* ═══ 6, 7, 8, 9 — antecedência: meses antes, noite anterior, minutos antes, depois de começar ═══ */
  {
    const M = montar({ agora: SP('2026-12-15', '10:00') });
    const dLonge = ['2027-03-03', '2027-03-04', '2027-03-06'].find((d) => M.tipo('Ygor', d) === 'trabalho');   /* um dia de folga de outro em que o Ygor trabalha */
    const longe = await M.tr.solicitar('Ygor', dLonge, 'todos');   /* uma consulta daqui a meses */
    assert.ok(longe.ok, '6: meses de antecedência: pode ' + JSON.stringify(longe.erro || ''));
    const C = longe.solicitacao.convidados[0];
    assert.ok((await M.tr.responder(C, longe.solicitacao.id, true)).ok && M.tipo('Ygor', dLonge) === 'folga', '6: confirmada com antecedência, sem precisar confirmar de novo');
    M.relogio.t = SP('2027-01-06', '22:00');
    const noite = await M.tr.solicitar('Adriano', '2027-01-07', 'Lucas');
    assert.ok(noite.ok, '7: na noite anterior: pode');
    M.relogio.t = SP('2027-01-07', '07:50');
    assert.ok((await M.tr.responder('Lucas', noite.solicitacao.id, true)).ok, '8: confirmar às 07:50 pra jornada das 08h: pode');
    const M2 = montar({ agora: SP('2027-01-07', '08:01') });
    const depois = await M2.tr.opcoes('Adriano', '2027-01-07');
    assert.ok(!depois.candidatos.length && depois.bloqueados.some((b) => /já começou/.test(b.motivos.join(' '))), '9: depois do início da jornada: bloqueado');
  }

  /* ═══ 10, 11, 12, 13, 15, 38 — horas a mais/a menos, descanso, feriado, especial ═══ */
  {
    const M = montar();
    /* 10/11: de uma semana pra outra mudaria a carga das duas — a validação recusa (mesma semana) */
    const v = await M.tr.validar('Adriano', 'Lucas', '2027-01-07', '2027-01-16');
    assert.ok(!v.ok && v.motivos.some((x) => /mesma semana/.test(x)), '10/11: trocar dias de semanas diferentes é recusado (geraria hora a mais numa e a menos na outra)');
    /* 15/38: o expediente especial (24/12) e o abono não entram em troca */
    const esp = await M.tr.opcoes('Adriano', '2026-12-24');
    assert.ok(!esp.candidatos.length && /expediente normal/.test(esp.sem_troca), '15: expediente especial: sem troca');
    /* 13: feriado não é dia de trabalho pra trocar, nem folga trocável */
    const fer = await M.tr.opcoes('Lucas', '2027-02-19');
    assert.ok(!fer.candidatos.length, '13: feriado: sem troca');
    const v13 = await M.tr.validar('Lucas', 'Adriano', '2027-02-18', '2027-02-19');
    assert.ok(!v13.ok, '13: o feriado não vira folga trocável');
    /* 12: domingo (descanso de todos) não é trocável */
    assert.ok(!(await M.tr.validar('Adriano', 'Lucas', '2027-01-07', '2027-01-10')).ok, '12: o domingo não entra na troca');
    /* 12: limite de dias seguidos (com a semana anterior e a seguinte) */
    await M.tr.salvarConfig({ max_dias_seguidos: 4 });
    const seq = await M.tr.validar('Adriano', 'Lucas', '2027-01-07', '2027-01-09');
    assert.ok(!seq.ok && seq.motivos.some((x) => /dias seguidos/.test(x)), '12: passaria do limite de dias seguidos');
    await M.tr.salvarConfig({ max_dias_seguidos: 6 });
    assert.ok((await M.tr.validar('Adriano', 'Lucas', '2027-01-07', '2027-01-09')).ok, 'com o limite de 6: passa');
  }

  /* ═══ 14 — férias, atestado, afastamento (lançamentos) e batidas já feitas ═══ */
  {
    const M = montar();
    M.R.lancamentos.push({ nome: 'Lucas', data: '2027-01-09', tipo: 'ferias' });
    const v = await M.tr.validar('Adriano', 'Lucas', '2027-01-07', '2027-01-09');
    assert.ok(!v.ok && v.motivos.some((x) => /ferias lançado/.test(x)), '14: férias de um dos dois: bloqueado');
    M.R.lancamentos.length = 0; M.R.batidas.push({ nome: 'Adriano', data: '2027-01-07' });
    assert.ok(!(await M.tr.validar('Adriano', 'Lucas', '2027-01-07', '2027-01-09')).ok, 'batida já feita numa das datas: bloqueado');
    M.R.batidas.length = 0; M.R.falha = true;
    const v2 = await M.tr.validar('Adriano', 'Lucas', '2027-01-07', '2027-01-09');
    assert.ok(!v2.ok && v2.incerto, 'sem conferir os registros: não valida (nunca no escuro)');
  }

  /* ═══ 16, 17 — cobertura do dia ═══ */
  {
    const M = montar();
    await M.tr.salvarConfig({ cobertura_min: { 0: 0, 1: 3, 2: 3, 3: 2, 4: 3, 5: 3, 6: 2 } });
    const v = await M.tr.validar('Adriano', 'Lucas', '2027-01-07', '2027-01-09');
    assert.ok(!v.ok && v.motivos.some((x) => /mínimo do dia/.test(x)), '16: a cobertura configurada pra quinta (3) não é atendida');
    await M.tr.salvarConfig({ cobertura_min: PT.CONFIG_PADRAO.cobertura_min, minimo_absoluto: 3 });
    assert.ok(!(await M.tr.validar('Adriano', 'Lucas', '2027-01-07', '2027-01-09')).ok, '17: o mínimo absoluto acima de quem trabalha: bloqueado');
    await M.tr.salvarConfig({ minimo_absoluto: 2 });
    assert.ok((await M.tr.validar('Adriano', 'Lucas', '2027-01-07', '2027-01-09')).ok, 'mínimo 2: passa (a troca mantém 2 trabalhando)');
  }

  /* ═══ 18, 19, 31 — duas aceitações ao mesmo tempo, falha na gravação, várias pendentes ═══ */
  {
    const M = montar();
    /* Lucas e Ygor de folga na terça 12/01 (exceção) — os dois elegíveis pra trocar com o Adriano (folga dele: qui 14/01) */
    const c = JSON.parse(JSON.stringify(M.esc.config().cfg)); c.excecoes['2027-01-12'] = [{ quem: 'Lucas', tipo: 'folga' }, { quem: 'Ygor', tipo: 'folga' }];
    assert.ok(M.esc.salvar(c, 'teste').ok);
    await M.tr.salvarConfig({ cobertura_min: { 0: 0, 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 }, minimo_absoluto: 1 });
    const op = await M.tr.opcoes('Adriano', '2027-01-12');
    assert.deepStrictEqual(op.candidatos.map((x) => x.nome).sort(), ['Lucas', 'Ygor'], 'dois elegíveis');
    const s = await M.tr.solicitar('Adriano', '2027-01-12', 'todos');
    assert.deepStrictEqual(s.solicitacao.convidados.sort(), ['Lucas', 'Ygor'], 'solicitação aberta aos dois');
    const [r1, r2] = await Promise.all([M.tr.responder('Lucas', s.solicitacao.id, true), M.tr.responder('Ygor', s.solicitacao.id, true)]);
    assert.deepStrictEqual([r1.ok, r2.ok].sort(), [false, true], '18: só UMA aceitação efetiva');
    assert.strictEqual(M.tr.efetivadas().length, 1, '18: uma troca só');
    /* 31: várias pendentes pra datas diferentes, ao mesmo tempo */
    const p1 = await M.tr.solicitar('Ygor', '2027-01-20', 'todos'), p2 = await M.tr.solicitar('Ygor', '2027-02-03', 'todos');
    assert.ok(p1.ok && p2.ok && (await M.tr.lista({ status: 'pendente' })).length === 2, '31: duas pendentes de datas diferentes');
    /* 19: a gravação falha no meio da confirmação: nada muda (a troca fica pendente) */
    const arq = path.join(M.dir, 'trocas.json'), bkp = fs.readFileSync(arq);
    const ren = fs.renameSync; fs.renameSync = () => { throw new Error('EIO'); };
    let r19; try { r19 = await M.tr.responder(p1.solicitacao.convidados[0], p1.solicitacao.id, true); } finally { fs.renameSync = ren; }
    assert.ok(!r19.ok && /nada mudou/.test(r19.erro), '19: falha na gravação: avisa');
    assert.deepStrictEqual([fs.readFileSync(arq).equals(bkp), M.tipo('Ygor', '2027-01-20'), (await M.tr.lista({})).find((x) => x.id === p1.solicitacao.id).status], [true, 'trabalho', 'pendente'], '19: nada pela metade — a escala e o arquivo como antes');
  }

  /* ═══ 32, 33 — atravessando o mês e o ano ═══ */
  {
    const M = montar({ agora: SP('2026-12-15', '10:00') });
    /* semana de 29/03 a 04/04/2027: a folga de quarta 31/03 ↔ a de quinta 01/04 */
    const w = PT.semanaDe('2027-03-31');
    const quem31 = ['Adriano', 'Lucas', 'Ygor'].find((x) => M.tipo(x, '2027-03-31') === 'folga'), quem01 = ['Adriano', 'Lucas', 'Ygor'].find((x) => M.tipo(x, '2027-04-01') === 'folga');
    assert.ok(w[0] === '2027-03-29' && quem31 && quem01 && quem31 !== quem01);
    const s = await M.tr.solicitar(quem31, '2027-04-01', quem01);
    assert.ok(s.ok && (await M.tr.responder(quem01, s.solicitacao.id, true)).ok && M.tipo(quem31, '2027-04-01') === 'folga', '32: troca atravessando o mês');
    /* semana de 27/12/2027 a 02/01/2028 */
    const q30 = ['Adriano', 'Lucas', 'Ygor'].find((x) => M.tipo(x, '2027-12-30') === 'folga'), q01 = ['Adriano', 'Lucas', 'Ygor'].find((x) => M.tipo(x, '2028-01-01') === 'folga');
    const s2 = await M.tr.solicitar(q30, '2028-01-01', q01);
    assert.ok(s2.ok && (await M.tr.responder(q01, s2.solicitacao.id, true)).ok && M.tipo(q30, '2028-01-01') === 'folga' && M.tipo(q01, '2027-12-30') === 'folga', '33: troca atravessando o ano');
  }

  /* ═══ 34 — a escala muda depois de uma troca confirmada: conflito avisado, troca não sobrescrita ═══ */
  {
    const M = montar();
    const s = await M.tr.solicitar('Adriano', '2027-01-07', 'Lucas'); await M.tr.responder('Lucas', s.solicitacao.id, true);
    const c = JSON.parse(JSON.stringify(M.esc.config().cfg)); c.feriados['2027-01-09'] = 'feriado de teste';
    assert.ok(M.esc.salvar(c, 'teste').ok);
    const v = (await M.tr.lista({})).find((x) => x.id === s.solicitacao.id);
    assert.ok(v.status === 'efetivada' && /alterada depois da troca/.test(v.conflito || ''), '34: o conflito aparece, a troca segue efetivada');
    /* 9 (mensagem anterior): solicitações concorrentes — a 1ª efetivada encerra a outra que dependia da data */
  }
  {
    const M = montar();
    const a = await M.tr.solicitar('Adriano', '2027-01-07', 'Lucas');
    const M2c = JSON.parse(JSON.stringify(M.esc.config().cfg));
    const b = await M.tr.solicitar('Lucas', '2027-01-09', 'Adriano');   /* o mesmo par pelo outro lado (sáb 09 ↔ qui 07) */
    assert.ok(a.ok && b.ok, 'duas pendentes concorrentes');
    await M.tr.responder('Lucas', a.solicitacao.id, true);
    assert.strictEqual((await M.tr.lista({})).find((x) => x.id === b.solicitacao.id).status, 'encerrada', 'a concorrente é encerrada automaticamente');
    void M2c;
  }

  /* ═══ sem substituto: ausência excepcional pra administração (não muda a escala) ═══ */
  {
    const M = montar();
    const op = await M.tr.opcoes('Adriano', '2027-01-04');   /* segunda: os três trabalham */
    assert.ok(!op.candidatos.length && /Não encontramos um funcionário disponível/.test(op.sem_troca) && op.pode_ausencia, 'sem substituto: a mensagem do documento');
    assert.ok(!(await M.tr.solicitar('Adriano', '2027-01-04', 'Lucas')).ok, 'não libera o dia sozinho');
    const au = await M.tr.ausencia('Adriano', '2027-01-04', '');
    assert.ok(au.ok && au.solicitacao.status === 'pendente_admin' && M.tipo('Adriano', '2027-01-04') === 'trabalho', 'ausência excepcional: vai pra administração, a escala não muda');
    assert.ok((await M.tr.adminDecidir(au.solicitacao.id, 'analisada', 'abonado')).ok && (await M.tr.lista({})).find((x) => x.id === au.solicitacao.id).status === 'analisada', 'o admin marca como analisada');
    /* aprovação manual ligada: o aceite vai pra administração; o admin aprova e só então vale */
    await M.tr.salvarConfig({ aprovacao_manual: true });
    const s = await M.tr.solicitar('Adriano', '2027-01-07', 'Lucas'); const r = await M.tr.responder('Lucas', s.solicitacao.id, true);
    assert.ok(r.pendente_admin && M.tipo('Adriano', '2027-01-07') === 'trabalho', 'aprovação manual: aceite não muda a escala ainda');
    assert.ok((await M.tr.adminDecidir(s.solicitacao.id, 'aprovar')).ok && M.tipo('Adriano', '2027-01-07') === 'folga', 'o admin aprova: vale');
    /* Codex #1332: o limite por mês (quando ligado) conta as que esperam a administração, e a aprovação confere de novo */
    {
      const M4 = montar();
      const c4 = JSON.parse(JSON.stringify(M4.esc.config().cfg)); c4.excecoes['2027-01-12'] = [{ quem: 'Lucas', tipo: 'folga' }, { quem: 'Ygor', tipo: 'folga' }]; M4.esc.salvar(c4, 't');
      await M4.tr.salvarConfig({ aprovacao_manual: true, limite_por_mes: 1, cobertura_min: { 0: 0, 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 }, minimo_absoluto: 1 });
      const a1 = await M4.tr.solicitar('Adriano', '2027-01-07', 'Lucas'); await M4.tr.responder('Lucas', a1.solicitacao.id, true);
      const a2 = await M4.tr.solicitar('Adriano', '2027-01-12', 'todos');
      assert.ok(!a2.ok && /limitou/.test(a2.erro || ''), 'Codex #1332: com 1 por mês, a 2ª do mês é recusada (a 1ª espera a administração)');
      /* e a aprovação confere: duas aguardando (limite ligado depois) — só a 1ª passa */
      const M5 = montar();
      const c5 = JSON.parse(JSON.stringify(M5.esc.config().cfg)); c5.excecoes['2027-01-12'] = [{ quem: 'Lucas', tipo: 'folga' }, { quem: 'Ygor', tipo: 'folga' }]; M5.esc.salvar(c5, 't');
      await M5.tr.salvarConfig({ aprovacao_manual: true, cobertura_min: { 0: 0, 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 }, minimo_absoluto: 1 });
      const b1 = await M5.tr.solicitar('Adriano', '2027-01-07', 'Lucas'); await M5.tr.responder('Lucas', b1.solicitacao.id, true);
      const b2 = await M5.tr.solicitar('Adriano', '2027-01-12', 'Ygor'); await M5.tr.responder('Ygor', b2.solicitacao.id, true);
      await M5.tr.salvarConfig({ limite_por_mes: 1 });
      assert.ok((await M5.tr.adminDecidir(b1.solicitacao.id, 'aprovar')).ok, 'a 1ª aprovada');
      const ap2 = await M5.tr.adminDecidir(b2.solicitacao.id, 'aprovar');
      assert.ok(!ap2.ok && /limite/.test(ap2.erro) && M5.tr.efetivadas().length === 1, 'Codex #1332: a aprovação confere o limite');
    }
    /* desligadas */
    await M.tr.salvarConfig({ habilitado: false });
    assert.ok(!(await M.tr.opcoes('Ygor', '2027-01-08')).ok, 'trocas desligadas');
    /* os limites existem e vêm desligados (o dono: sem antecedência mínima nem limite de quantidade) */
    assert.deepStrictEqual([PT.CONFIG_PADRAO.antecedencia_min_horas, PT.CONFIG_PADRAO.limite_por_mes], [0, 0], 'sem antecedência mínima e sem limite, por padrão');
  }

  /* ═══ o módulo inteiro (ponto/index.js) com o Supabase de mentira: as rotas, quem é quem e a apuração (25–27, 30, 35, 36) ═══ */
  const db = {
    funcionarios: [{ id: 1, nome: 'Adriano Souza', ativo: true }, { id: 2, nome: 'Lucas Lima', ativo: true }, { id: 3, nome: 'Ygor Reis', ativo: true }],
    config: [{ id: 1, latitude: -23.6, longitude: -46.7, raio_metros: 300, almoco_minimo: 60, tolerancia_min: 10, jornada_min: { 0: 0, 1: 528, 2: 528, 3: 528, 4: 528, 5: 528, 6: 0 } }],
    batidas: [], lancamentos: [], aprovacoes: [], solicitacoes_batida: [], correcoes_ponto: [], escalas: [], escala_funcionario: [],
  };
  let idb = 1000;
  const bat = (fid, data, e, sa, ra, s) => { for (const [t, h] of [['entrada', e], ['saida_almoco', sa], ['retorno_almoco', ra], ['saida', s]]) if (h) db.batidas.push({ id: idb++, funcionario_id: fid, data, tipo: t, momento: new Date(`${data}T${h}:00-03:00`).toISOString(), correcao_pendente: false }); };
  function filtrar(rows, qs) {
    let out = rows.slice();
    for (const [k, v] of qs) {
      if (['select', 'order', 'limit'].includes(k)) continue;
      const mm = /^(eq|is|gte|lte|in)\.(.*)$/.exec(v); if (!mm) continue;
      out = out.filter((r) => { const x = r[k];
        if (mm[1] === 'eq') return String(x) === String(mm[2]);
        if (mm[1] === 'is') return mm[2] === 'false' ? !x : mm[2] === 'true' ? !!x : x == null;
        if (mm[1] === 'gte') return String(x) >= mm[2];
        if (mm[1] === 'lte') return String(x) <= mm[2];
        if (mm[1] === 'in') return mm[2].replace(/[()]/g, '').split(',').includes(String(x));
        return true; });
    }
    return out;
  }
  const resp = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => (body == null ? '' : JSON.stringify(body)) });
  require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: async (url, opts) => {
    const u = new URL(url); const tab = u.pathname.split('/').pop(); const qs = [...u.searchParams.entries()];
    if ((opts && opts.method || 'GET') === 'GET') { let rows = filtrar(db[tab] || [], qs); if (tab === 'batidas' || tab === 'lancamentos') rows = rows.map((r) => Object.assign({}, r, { funcionarios: db.funcionarios.find((f) => f.id === r.funcionario_id) })); return resp(200, rows); }
    return resp(200, []);
  } };
  const ponto = require('../ponto/index.js');
  const handle = ponto.routes(async (req) => req._body || {});
  const chamar = async (method, p, body, adm) => { const u = new URL('http://x' + p); const res = { _s: 0, _b: '', writeHead(s) { this._s = s; }, setHeader() {}, end(b) { this._b = String(b || ''); } };
    await handle({ method, url: p, _body: body, headers: adm ? { 'x-admin-token': process.env.PONTO_ADMIN_TOKEN } : {} }, res, u); let j = null; try { j = JSON.parse(res._b); } catch (e) { j = res._b; } return { s: res._s, j }; };
  const crypto = require('crypto');
  const tokenDe = (fid) => { const pl = `${fid}.${Date.now() + 3600e3}.${crypto.createHash('sha256').update('').digest('hex').slice(0, 12)}`; return Buffer.from(pl).toString('base64') + '.' + crypto.createHmac('sha256', process.env.PONTO_SESSION_SECRET).update(pl).digest('hex'); };
  {
    /* a pessoa vem do token: Ygor não aceita a solicitação feita pro Lucas, nem fingindo no corpo */
    const s = await chamar('POST', '/ponto/folgas/solicitar', { token: tokenDe(1), data: '2027-01-07', com: 'Lucas' });
    assert.ok(s.s === 200 && s.j.ok, 'rota: solicitar ' + JSON.stringify(s.j));
    const sid = s.j.solicitacao.id;
    const rec = await chamar('POST', '/ponto/folgas/minhas', { token: tokenDe(2) });
    assert.ok(rec.j.ok && rec.j.solicitacoes.some((x) => x.id === sid && x.posso_aceitar), 'rota: o Lucas vê o pedido recebido (o aviso no painel)');
    const fing = await chamar('POST', '/ponto/folgas/responder', { token: tokenDe(3), id: sid, aceitar: true, nome: 'Lucas' });
    assert.ok(!fing.j.ok, 'rota: o Ygor não aceita pelo Lucas');
    assert.strictEqual((await chamar('POST', '/ponto/folgas/minhas', { token: 'falso' })).s, 401, 'rota: sem sessão, 401');
    /* 35: com a troca só PENDENTE, o Adriano que falta em 07/01 tem falta */
    const relPend = (await chamar('GET', '/ponto/admin/dias?funcionario_id=1&inicio=2027-01-07&fim=2027-01-07', null, true)).j.dias[0];
    assert.ok(relPend.prog.tipo === 'trabalho' && relPend.esperado === 504, '35: pendente: o Adriano segue devendo a jornada de 07/01');
    const ac = await chamar('POST', '/ponto/folgas/responder', { token: tokenDe(2), id: sid, aceitar: true });
    assert.ok(ac.j.ok && ac.j.efetivada, 'rota: o Lucas aceita pela conta dele');
    /* 25, 26, 27: a expectativa de batidas segue a troca — Adriano de folga em 07/01 (sem falta), Lucas trabalha (jornada normal) */
    bat(2, '2027-01-07', '08:00', '12:00', '13:36', '18:00');
    const dA = (await chamar('GET', '/ponto/admin/dias?funcionario_id=1&inicio=2027-01-07&fim=2027-01-09', null, true)).j.dias;
    const dL = (await chamar('GET', '/ponto/admin/dias?funcionario_id=2&inicio=2027-01-07&fim=2027-01-09', null, true)).j.dias;
    const a7 = dA.find((x) => x.data === '2027-01-07'), l7 = dL.find((x) => x.data === '2027-01-07'), a9 = dA.find((x) => x.data === '2027-01-09'), l9 = dL.find((x) => x.data === '2027-01-09');
    assert.deepStrictEqual([a7.prog.tipo, a7.esperado, a7.falta, a7.prog.troca && a7.prog.troca.com], ['folga', 0, false, 'Lucas'], '25/26: Adriano de folga em 07/01 — nada esperado, sem falta');
    assert.deepStrictEqual([l7.prog.tipo, l7.trabalhado, l7.saldo_efetivo, l7.folga_trabalhada], ['trabalho', 504, 0, 0], '27: Lucas trabalha na antiga folga — jornada normal, sem extra, sem "folga trabalhada"');
    assert.deepStrictEqual([a9.prog.tipo, a9.esperado, l9.prog.tipo], ['trabalho', 504, 'folga'], 'sábado 09/01: Adriano trabalha, Lucas folga');
    /* 36: o substituto (Lucas) aceita e não comparece no sábado de trabalho dele? (o caso do documento: Lucas falta em 07/01) */
    db.batidas = db.batidas.filter((b) => !(b.funcionario_id === 2 && b.data === '2027-01-07'));
    const l7b = (await chamar('GET', '/ponto/admin/dias?funcionario_id=2&inicio=2027-01-07&fim=2027-01-07', null, true)).j.dias[0];
    assert.deepStrictEqual([l7b.prog.tipo, l7b.esperado], ['trabalho', 504], '36: a ausência é do Lucas (quem assumiu a quinta)');
    /* 30: o relatório do mês segue a escala vigente (o Adriano sem falta no dia da folga trocada) */
    const R = (await chamar('GET', '/ponto/admin/relatorio?ano=2027&mes=1', null, true)).j.relatorio;
    const ra = R.find((x) => x.funcionario_id === 1);
    const rl = R.find((x) => x.funcionario_id === 2), da7 = ra.detalhe.find((x) => x.data === '2027-01-07'), dl7 = rl.detalhe.find((x) => x.data === '2027-01-07'), da9 = ra.detalhe.find((x) => x.data === '2027-01-09');
    assert.deepStrictEqual([da7.esperado, da7.falta, da7.prog.tipo, dl7.esperado, dl7.prog.tipo, da9.esperado], [0, false, 'folga', 504, 'trabalho', 504], '30: o fechamento do mês segue a escala vigente (Adriano nada devido em 07/01; Lucas e o sábado do Adriano, a jornada)');
    /* o admin vê tudo, com o comprovante */
    const adm = await chamar('GET', '/ponto/admin/trocas', null, true);
    assert.ok(adm.j.ok && adm.j.solicitacoes.some((x) => x.id === sid && x.status === 'efetivada'), 'admin: a lista');
    assert.strictEqual((await chamar('GET', '/ponto/admin/trocas', null, false)).s, 401, 'admin: sem a chave, 401');
    const comp = await chamar('GET', '/ponto/admin/trocas/comprovante?id=' + sid, null, true);
    assert.ok(typeof comp.j === 'string' && comp.j.includes('Comprovante de troca de folga') && comp.j.includes('Aceito por'), 'o comprovante');
    const compF = await chamar('POST', '/ponto/folgas/comprovante', { token: tokenDe(1), id: sid });
    assert.ok(compF.j.ok && /Comprovante/.test(compF.j.html), 'o comprovante pelo funcionário');
    assert.ok(!(await chamar('POST', '/ponto/folgas/comprovante', { token: tokenDe(3), id: sid })).j.ok, 'quem não está na troca não vê o comprovante');
  }
  /* ═══ Codex #1332 ═══ */
  {
    /* duas aprovações manuais do mesmo par, ao mesmo tempo: só uma vale (a 2ª desfaria a 1ª) */
    const M = montar();
    await M.tr.salvarConfig({ aprovacao_manual: true });
    const s1 = await M.tr.solicitar('Adriano', '2027-01-07', 'Lucas'); await M.tr.responder('Lucas', s1.solicitacao.id, true);
    const s2 = await M.tr.solicitar('Adriano', '2027-01-07', 'Lucas'); await M.tr.responder('Lucas', s2.solicitacao.id, true);
    assert.ok(s1.solicitacao.id !== s2.solicitacao.id, 'duas solicitações esperando a administração');
    const [x1, x2] = await Promise.all([M.tr.adminDecidir(s1.solicitacao.id, 'aprovar'), M.tr.adminDecidir(s2.solicitacao.id, 'aprovar')]);
    assert.deepStrictEqual([[x1.ok, x2.ok].filter(Boolean).length, M.tr.efetivadas().length, M.tipo('Adriano', '2027-01-07')], [1, 1, 'folga'], 'Codex #1332: duas aprovações juntas — só uma efetiva e a troca fica feita');
    /* a reversão pedida pelo Lucas: o Adriano vê que volta a TRABALHAR em 07/01 e a folgar em 09/01 */
    const efe = (await M.tr.lista({ status: 'efetivada' }))[0];
    /* a outra, que esperava a administração com as mesmas datas, fica encerrada (não fica pendurada pra ser aprovada depois) */
    const outra = (await M.tr.lista({})).find((x) => x.tipo === 'troca' && x.id !== efe.id);
    assert.strictEqual(outra.status, 'encerrada', 'Codex #1332: a concorrente que esperava a administração é encerrada');
    /* a escala muda (o admin) ENQUANTO a aprovação valida: a aprovação confere a escala de agora, dentro da fila, e não efetiva */
    {
      const M3 = montar();
      await M3.tr.salvarConfig({ aprovacao_manual: true });
      const s3 = await M3.tr.solicitar('Adriano', '2027-01-07', 'Lucas'); await M3.tr.responder('Lucas', s3.solicitacao.id, true);
      const reg0 = M3.R; let mexeu = false;
      reg0.batidas = { filter: () => { if (!mexeu) { mexeu = true; const c = JSON.parse(JSON.stringify(M3.esc.config().cfg)); c.excecoes['2027-01-09'] = [{ quem: 'Adriano', tipo: 'folga' }, { quem: 'Lucas', tipo: 'trabalho' }]; c.excecoes['2027-01-07'] = [{ quem: 'Adriano', tipo: 'folga' }, { quem: 'Lucas', tipo: 'trabalho' }]; assert.ok(M3.esc.salvar(c, 'admin').ok); } return []; } };
      const ap = await M3.tr.adminDecidir(s3.solicitacao.id, 'aprovar');
      assert.ok(!ap.ok && /escala mudou/.test(ap.erro) && !M3.tr.efetivadas().length, 'Codex #1332: a escala mudou durante a aprovação — não efetiva ' + JSON.stringify(ap));
    }
    await M.tr.salvarConfig({ aprovacao_manual: false });
    const rv = await M.tr.pedirReversao('Lucas', efe.id);
    const vA = (await M.tr.lista({ nome: 'Adriano', quem: 'Adriano' })).find((x) => x.id === rv.solicitacao.id);
    assert.deepStrictEqual([vA.minha_trabalho, vA.minha_folga], ['2027-01-07', '2027-01-09'], 'Codex #1332: a prévia da reversão é a do papel de quem olha');
    const vL = (await M.tr.lista({ nome: 'Lucas', quem: 'Lucas' })).find((x) => x.id === efe.id);
    assert.deepStrictEqual([vL.minha_trabalho, vL.minha_folga], ['2027-01-07', '2027-01-09'], 'o Lucas (convidado da troca): trabalha em 07/01 e folga em 09/01');
    /* o filtro do período pelas duas datas (a troca que atravessa o mês aparece nos dois meses) */
    const MM = montar({ agora: SP('2026-12-15', '10:00') });
    const q31 = ['Adriano', 'Lucas', 'Ygor'].find((x) => MM.tipo(x, '2027-03-31') === 'folga'), q01 = ['Adriano', 'Lucas', 'Ygor'].find((x) => MM.tipo(x, '2027-04-01') === 'folga');
    const sm = await MM.tr.solicitar(q31, '2027-04-01', q01);
    assert.ok((await MM.tr.lista({ inicio: '2027-03-01', fim: '2027-03-31' })).some((x) => x.id === sm.solicitacao.id), 'Codex #1332: aparece em março');
    assert.ok((await MM.tr.lista({ inicio: '2027-04-01', fim: '2027-04-30' })).some((x) => x.id === sm.solicitacao.id), '…e em abril');
    assert.ok(!(await MM.tr.lista({ inicio: '2027-05-01', fim: '2027-05-31' })).length, '…e não em maio');
  }
  {
    /* o arquivo das trocas ilegível NÃO desfaz as trocas: vale o último retrato bom; sem nenhum, a escala não é calculada (erro) */
    const M = montar();
    const s1 = await M.tr.solicitar('Adriano', '2027-01-07', 'Lucas'); await M.tr.responder('Lucas', s1.solicitacao.id, true);
    assert.strictEqual(M.tipo('Adriano', '2027-01-07'), 'folga');
    fs.writeFileSync(path.join(M.dir, 'trocas.json'), '{ quebrado');
    assert.strictEqual(M.tipo('Adriano', '2027-01-07'), 'folga', 'Codex #1332: arquivo ilegível — a troca segue (o último retrato bom)');
    const esc2 = E.criar({ arquivo: path.join(M.dir, 'escala.json') });
    const tr2 = PT.criar({ arquivo: path.join(M.dir, 'trocas.json'), escala: esc2 }); esc2.usarTrocas(() => tr2.efetivadas());
    assert.throws(() => esc2.programa('Adriano', '2027-01-07'), /não pôde ser lido/, 'sem retrato bom (o processo acabou de subir): erro, nunca "sem troca"');
  }
  /* Codex #1332: pedido aberto ao Lucas não é "o mesmo" que pedido à Maria/todos — não finge que enviou; e o comprovante da reversão
     mostra as datas do solicitante conforme o papel dele na troca original */
  {
    const M = montar();
    const t1 = await M.tr.solicitar('Adriano', '2027-01-07', 'Lucas');
    assert.ok(t1.ok, 'pedido ao Lucas');
    const outro = await M.tr.solicitar('Adriano', '2027-01-07', 'todos');
    const mesmoPedido = await M.tr.solicitar('Adriano', '2027-01-07', 'Lucas');
    assert.ok(mesmoPedido.ok && mesmoPedido.repetida, 'o mesmo pedido (clique duplo) devolve o que existe');
    /* só o Lucas é elegível, então "todos" = [Lucas], mas é difusão (aberta): não é o mesmo pedido, e a resposta não finge sucesso */
    assert.ok(!outro.ok && /Cancele/.test(outro.erro), 'convidados diferentes: recusa explícita em vez de repetida');
    await M.tr.responder('Lucas', t1.solicitacao.id, true);
    const rotas = require('../ponto/ponto-trocas-rotas').criar({ trocas: M.tr, funcionarioDoToken: async () => null, adminOk: () => true, readBody: async () => ({}), json: () => {}, dataSP: () => '2027-01-01' });
    const comp = async (id) => { let corpo = ''; await rotas({ method: 'GET' }, { writeHead() {}, end(x) { corpo = x; } }, new URL('http://x/ponto/admin/trocas/comprovante?id=' + id)); return corpo; };
    const linha = (h, rot) => { const m = h.match(new RegExp('<th>' + rot + '</th><td>([^<]*)</td>')); return m && m[1]; };
    for (const [quem, trabalha, folga] of [['Adriano', '07/01/2027', '09/01/2027'], ['Lucas', '09/01/2027', '07/01/2027']]) {
      const rv = await M.tr.pedirReversao(quem, t1.solicitacao.id);
      assert.ok(rv.ok, 'reversão pedida por ' + quem);
      const h = await comp(rv.solicitacao.id);
      assert.deepStrictEqual([linha(h, 'Solicitante volta a trabalhar em'), linha(h, 'Solicitante volta a folgar em')], [trabalha, folga], 'comprovante da reversão pedida por ' + quem);
      await M.tr.cancelar(quem, rv.solicitacao.id);
    }
  }
  /* Codex #1332: a reversão que depende de uma troca posterior vai pra administração — e tem saída quando a de depois é desfeita */
  {
    const M = montar();
    await M.tr.salvarConfig({ cobertura_min: { 0: 0, 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 }, minimo_absoluto: 1 });
    const t1 = await M.tr.solicitar('Adriano', '2027-01-07', 'Lucas'); await M.tr.responder('Lucas', t1.solicitacao.id, true);   /* A folga 07, trabalha 09 */
    const t2 = await M.tr.solicitar('Adriano', '2027-01-06', 'Ygor');   /* o Adriano (agora de folga em 07) folga em 06 e dá o 07 pro Ygor */
    assert.ok(t2.ok, 'a 2ª troca (mesma semana, envolvendo uma data da 1ª) ' + JSON.stringify(t2.erro || ''));
    const c2 = t2.solicitacao.convidados[0]; assert.ok((await M.tr.responder(c2, t2.solicitacao.id, true)).ok, 'a 2ª efetivada');
    /* as duas trocas no mesmo 07/01, aplicadas na ordem em que foram efetivadas */
    assert.deepStrictEqual(['Adriano', 'Lucas', 'Ygor'].map((x) => [M.tipo(x, '2027-01-06'), M.tipo(x, '2027-01-07'), M.tipo(x, '2027-01-09')]),
      [['folga', 'trabalho', 'trabalho'], ['trabalho', 'trabalho', 'folga'], ['trabalho', 'folga', 'trabalho']], 'duas trocas na mesma data: a escala segue a ordem das efetivações');
    const r1 = await M.tr.pedirReversao('Lucas', t1.solicitacao.id);
    const ac = await M.tr.responder('Adriano', r1.solicitacao.id, true);
    const t2dat = (await M.tr.lista({})).find((x) => x.id === t2.solicitacao.id);
    if (t2dat.troca.datas.some((dt) => ['2027-01-07', '2027-01-09'].includes(dt))) {
      assert.ok(ac.ok && ac.pendente_admin, 'a reversão aceita depende da troca de depois: vai pra administração');
      const ap1 = await M.tr.adminDecidir(r1.solicitacao.id, 'aprovar');
      assert.ok(!ap1.ok && /reverta-a primeiro/.test(ap1.erro), 'Codex #1332: a administração vê o que falta (reverter a de depois)');
      const r2 = await M.tr.pedirReversao(t2dat.troca.a, t2.solicitacao.id); assert.ok((await M.tr.responder(t2dat.troca.b, r2.solicitacao.id, true)).ok, 'a de depois é revertida');
      const ap2 = await M.tr.adminDecidir(r1.solicitacao.id, 'aprovar');
      assert.ok(ap2.ok && ap2.efetivada && M.tipo('Adriano', '2027-01-07') === 'trabalho' && M.tipo('Lucas', '2027-01-07') === 'folga', 'Codex #1332: e então a administração conclui a reversão ' + JSON.stringify(ap2));
    } else assert.fail('o cenário não montou a dependência: ' + JSON.stringify(t2dat.troca));
  }
  /* 37 — a continuidade de dez/jan/fev: sem troca, a escala vigente é a original (o teste da 5x2 confere o rodízio dia a dia) */
  {
    const M = montar();
    for (const d of ['2026-12-16', '2026-12-24', '2027-01-02', '2027-02-10', '2027-02-19']) for (const nn of ['Adriano', 'Lucas', 'Ygor']) assert.deepStrictEqual(M.esc.programa(nn, d), M.esc.programaBase(nn, d), '37: ' + nn + ' ' + d);
  }
  console.log('ok — troca de folgas: a troca regular (aceite, recusa, cancelamento, expiração, reversão), sem antecedência mínima nem limite, as travas (semana, especial, feriado, domingo, dias seguidos, férias, batidas, cobertura, mínimo), duas aceitações ao mesmo tempo, a falha na gravação, mês e ano, conflito posterior, ausência excepcional, aprovação manual; pelo ponto inteiro: quem é quem, a apuração e o relatório seguindo a troca, o comprovante');
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
