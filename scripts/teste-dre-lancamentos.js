'use strict';
/* 23/12/2026 — OS LANÇAMENTOS DO DRE (docs/NORTE-DRE.md, D2): lib/dre-lancamentos, as rotas (lib/checkout/rotas-dre) e a tela, com o
   código de produção.
     A  criar, somar por tipo, previsto separado do confirmado; o mesmo pedido de novo não dobra;
     B  o que não vale é recusado (valor, categoria e sócio desativados, datas), sem gravar nada;
     C  mudar, confirmar, apagar (com rastro) e restaurar; quem mexeu e o que era; a rev velha: 409;
     D  todo mês: ler não grava; a ocorrência confirmada não nasce de novo, nem mudando de mês, nem apagada; o dia 31; o vencimento no mês
        seguinte; parar; mudar este e os próximos sem mexer nos de trás nem dobrar os da frente;
     D2 a lista do que se repete, "repete até", mudar daqui em diante sem mexer no confirmado, e o modelo trocado que não volta por cima;
     E  o arquivo estragado não vira lista vazia; o disco que falha não apaga o que estava; sobrevive a reinício;
     F  as rotas: só admin, empresa sem DRE 404, de outro site não grava, o mês de São Paulo;
     G  a tela: o valor digitado vira centavos sem chute; a chave no header;
     H  (01/01/2027) os nomes já usados: um por nome, a grafia e a categoria do uso mais recente, os mais usados primeiro; e a tela só preenche o que está vazio. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const DL = require('../lib/dre-lancamentos');
const DC = require('../lib/dre-config');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drel-'));
const T = Date.parse('2026-12-23T12:00:00Z');
const cfg = Object.assign(DC.padrao(), { socios: [{ id: 'um', nome: 'Um', ativo: true }, { id: 'dois', nome: 'Dois', ativo: false }] });
let n = 0;
const d = (o) => Object.assign({ categoria: 'aluguel', socio: null, fornecedor: '', descricao: 'Aluguel', centavos: 1000, mes: '2026-12', vencimento: null, status: 'previsto', obs: '' }, o);
const agir = (a, p, c, quem) => DL.agir(a, c || cfg, p, quem || 'diego', T);
const criar = (a, o, repete, c) => { const r = agir(a, { acao: 'criar', pedido: 'pedido-' + (++n), dados: d(o), repete }, c); assert.ok(r.ok, r.erro); return r.lancamento; };
const mes = (a, m, c) => { const r = DL.doMes(a, c || cfg, m); assert.ok(r.ok, r.erro); return r; };
const recusa = (r, st, re) => { assert.strictEqual(r.ok, false, JSON.stringify(r).slice(0, 200)); assert.strictEqual(r.status, st, r.erro); assert.ok(re.test(r.erro), r.erro); };
const arq = (x) => DL.arquivo(path.join(dir, x));

(async () => {
  /* ═══ A ═══ */
  const a = arq('a');
  assert.deepStrictEqual(mes(a, '2026-12').lancamentos, []);
  assert.ok(!fs.existsSync(a), 'ler não cria arquivo');
  criar(a, { centavos: 10, status: 'confirmado' }); criar(a, { centavos: 20, status: 'confirmado', descricao: ' Outro \n aluguel ' });
  criar(a, { centavos: 5 }); criar(a, { categoria: 'outras-receitas', centavos: 7 }); criar(a, { categoria: DC.RETIRADA, socio: 'um', centavos: 300, status: 'confirmado' }); criar(a, { mes: '2027-01', centavos: 999 });
  { const r = mes(a, '2026-12');
    assert.deepStrictEqual(r.totais, { despesa: { previsto: 5, confirmado: 30 }, receita: { previsto: 7, confirmado: 0 }, retirada: { previsto: 0, confirmado: 300 }, conferencia: { previsto: 0, confirmado: 0 }, guia: { previsto: 0, confirmado: 0 }, credito: { previsto: 0, confirmado: 0 }, imposto: { previsto: 0, confirmado: 0 } });
    const y = arq('moto'); criar(y, { categoria: 'motoboy-flex', centavos: 90000, status: 'confirmado' });
    assert.deepStrictEqual([mes(y, '2026-12').totais.despesa.confirmado, mes(y, '2026-12').totais.conferencia.confirmado], [0, 90000], 'o motoboy pago não soma nas despesas (já saiu nos pedidos)');
    assert.ok(r.lancamentos.some((l) => l.descricao === 'Outro aluguel') && r.lancamentos.length === 5); }
  { const p = { acao: 'criar', pedido: 'clique-duplo', dados: d({ descricao: 'Uma vez' }) };
    const x = agir(a, p), y = agir(a, p);
    assert.ok(x.ok && y.ok && y.igual === true && x.lancamento.id === y.lancamento.id && mes(a, '2026-12').lancamentos.filter((l) => l.descricao === 'Uma vez').length === 1, 'o mesmo pedido não dobra'); }

  /* ═══ B ═══ */
  { const antes = fs.readFileSync(a, 'utf8');
    const nao = (o, re) => recusa(agir(a, { acao: 'criar', pedido: 'recusado-' + (++n), dados: d(o) }), 400, re);
    for (const v of [0, -5, 1.5, '10', null, NaN]) nao({ centavos: v }, /maior que zero/);
    nao({ centavos: 1e12 }, /alto demais/); nao({ categoria: 'nada' }, /escolha a categoria/); nao({ descricao: '  ' }, /falta preencher/);
    nao({ mes: '2026-13' }, /mês de referência/); nao({ vencimento: '2026-02-30' }, /vencimento é inválida/); nao({ status: 'toString' }, /previsto ou confirmado/);
    nao({ categoria: DC.RETIRADA }, /escolha o sócio/); nao({ categoria: DC.RETIRADA, socio: 'dois' }, /"Dois" está desativado/); nao({ obs: 'x'.repeat(501) }, /até 500/);
    recusa(agir(a, { acao: 'criar', dados: d() }), 400, /número do pedido/); recusa(agir(a, { acao: 'zerar' }), 400, /desconhecida/); recusa(agir(a, null), 400, /desconhecida/);
    recusa(agir(a, { acao: 'mudar', id: 'L999', rev: 1, dados: d() }), 404, /não encontrado/);
    recusa(DL.doMes(a, cfg, '12/2026'), 400, /mês inválido/);
    assert.strictEqual(fs.readFileSync(a, 'utf8'), antes, 'recusado não grava');
    assert.strictEqual(criar(a, { socio: 'um' }).socio, null, 'sócio só na retirada'); }

  /* ═══ a guia do Simples (D5) ═══ */
  { const g = arq('das'), DAS = 'simples-nacional-das', x = (o, mais) => agir(g, Object.assign({ acao: 'criar', pedido: 'guia-' + (++n) + '-xx', dados: d(Object.assign({ categoria: DAS, descricao: 'DAS', centavos: 700, mes: '2026-11', vencimento: '2026-12-20', status: 'confirmado' }, o)) }, mais));
    recusa(x({ mes: '2026-12' }), 400, /vence no mês seguinte/); recusa(x({ mes: '2026-12', vencimento: null }), 400, /ainda não acabou/); recusa(x({}, { repete: true }), 400, /não se repete/);
    const l = x({}); assert.ok(l.ok, l.erro); assert.ok(x({ centavos: 50, status: 'previsto' }).ok); criar(g, { mes: '2026-11', status: 'confirmado' });
    assert.deepStrictEqual(DL.guiasDoMes(g, cfg, '2026-11'), { ok: true, pagas: [{ id: l.lancamento.id, centavos: 700, anexos: 0 }], previstas: 1 }, 'só a paga vale; o aluguel não é guia');
    assert.deepStrictEqual([mes(g, '2026-11').totais.imposto, mes(g, '2026-11').totais.despesa.confirmado], [{ previsto: 50, confirmado: 700 }, 1000], 'a guia não soma nas despesas');
    const v = x({ mes: '2026-12', vencimento: '2027-01-20', status: 'previsto' }); assert.ok(v.ok, 'a do mês corrente pode ser prevista');
    recusa(agir(g, { acao: 'status', id: v.lancamento.id, rev: v.lancamento.rev, status: 'confirmado' }), 400, /ainda não acabou/);
    const na = (iso) => DL.agir(g, cfg, { acao: 'status', id: v.lancamento.id, rev: v.lancamento.rev, status: 'confirmado' }, 'd', Date.parse(iso));
    recusa(na('2027-01-01T02:00:00Z'), 400, /ainda não acabou/); assert.ok(na('2027-01-01T04:00:00Z').ok, 'virou janeiro em São Paulo');
    const rep = criar(g, { mes: '2026-10', descricao: 'Repete' }, true); recusa(agir(g, { acao: 'mudar', id: rep.id, rev: rep.rev, proximos: true, dados: d({ mes: '2026-10', categoria: DAS, descricao: 'Repete' }) }), 400, /não se repete/);
    fs.writeFileSync(g, '{'); assert.strictEqual(DL.guiasDoMes(g, cfg, '2026-11').ok, false, 'o arquivo que não lê não é "sem guia"'); }

  /* ═══ C ═══ */
  { const l = criar(a, { descricao: 'Luz', centavos: 500 });
    let r = agir(a, { acao: 'mudar', id: l.id, rev: l.rev, dados: d({ descricao: 'Luz', centavos: 650, status: 'confirmado' }) }, null, 'angela');
    assert.ok(r.ok && r.lancamento.rev === 2);
    assert.deepStrictEqual(r.lancamento.historico[1], { em: new Date(T).toISOString(), por: 'angela', acao: 'mudou', antes: { centavos: 500, status: 'previsto' } });
    recusa(agir(a, { acao: 'status', id: l.id, rev: 1, status: 'previsto' }), 409, /outra pessoa/);
    r = agir(a, { acao: 'status', id: l.id, rev: 2, status: 'previsto' }); assert.strictEqual(r.lancamento.status, 'previsto');
    const soma = mes(a, '2026-12').totais.despesa.previsto;
    r = agir(a, { acao: 'apagar', id: l.id, rev: 3 }); assert.ok(r.ok && r.lancamento.apagado.por === 'diego');
    const m = mes(a, '2026-12');
    assert.ok(m.totais.despesa.previsto === soma - 650 && !m.lancamentos.some((x) => x.id === l.id) && m.apagados.some((x) => x.id === l.id && x.historico.length === 4), 'fora da conta, com o rastro');
    recusa(agir(a, { acao: 'mudar', id: l.id, rev: 4, dados: d() }), 409, /está apagado/);
    r = agir(a, { acao: 'restaurar', id: l.id, rev: 4 }); assert.ok(r.ok && r.lancamento.apagado === null && mes(a, '2026-12').totais.despesa.previsto === soma);
    recusa(agir(a, { acao: 'restaurar', id: l.id, rev: 5 }), 409, /não está apagado/);
    /* a categoria desativada: não entra em lançamento novo, mas o que já estava nela continua podendo ser confirmado */
    const c2 = JSON.parse(JSON.stringify(cfg)); c2.categorias[0].ativa = false;
    recusa(agir(a, { acao: 'criar', pedido: 'desativada-1', dados: d() }, c2), 400, /"Aluguel" está desativada/);
    assert.ok(agir(a, { acao: 'status', id: l.id, rev: 5, status: 'confirmado' }, c2).ok); }

  /* ═══ D ═══ */
  { const b = arq('b');
    const l = criar(b, { mes: '2026-12', vencimento: '2027-01-31', status: 'confirmado' }, true);
    assert.ok(l.repete && l.recorrente === 'R1');
    const cru = fs.readFileSync(b, 'utf8');
    assert.deepStrictEqual(mes(b, '2026-11').lancamentos, [], 'não nasce pra trás');
    const jan = mes(b, '2027-01').lancamentos;
    assert.deepStrictEqual(jan.map((x) => [x.id, x.rev, x.status, x.vencimento, x.repete]), [['R1@2027-01', 0, 'previsto', '2027-02-28', true]], 'previsto, vence no mês seguinte, 31 vira o último dia');
    assert.strictEqual(mes(b, '2028-01').lancamentos[0].vencimento, '2028-02-29');
    assert.strictEqual(mes(b, '2026-12').lancamentos.length, 1, 'o mês em que nasceu não dobra');
    assert.strictEqual(fs.readFileSync(b, 'utf8'), cru, 'ler não grava');
    /* confirmar a de janeiro: vira lançamento e não nasce outra */
    let r = agir(b, { acao: 'status', id: 'R1@2027-01', rev: 0, status: 'confirmado' }); assert.ok(r.ok, r.erro);
    assert.deepStrictEqual(mes(b, '2027-01').lancamentos.map((x) => [x.id, x.status]), [['L2', 'confirmado']]);
    recusa(agir(b, { acao: 'status', id: 'R1@2027-01', rev: 0, status: 'confirmado' }), 409, /recarregue/);
    recusa(agir(b, { acao: 'status', id: 'R1@2026-11', rev: 0, status: 'confirmado' }), 409, /recarregue/);
    /* fevereiro jogado pra março: fevereiro fica vazio e março tem os dois */
    r = agir(b, { acao: 'mudar', id: 'R1@2027-02', rev: 0, dados: d({ mes: '2027-03' }) }); assert.ok(r.ok, r.erro);
    assert.deepStrictEqual([mes(b, '2027-02').lancamentos.length, mes(b, '2027-03').lancamentos.length], [0, 2]);
    /* apagar só abril */
    assert.ok(agir(b, { acao: 'apagar', id: 'R1@2027-04', rev: 0 }).ok);
    assert.deepStrictEqual([mes(b, '2027-04').lancamentos.length, mes(b, '2027-04').apagados.length, mes(b, '2027-05').lancamentos.length], [0, 1, 1]);
    /* julho confirmado antes da hora; em junho o valor muda "daqui pra frente" */
    assert.ok(agir(b, { acao: 'status', id: 'R1@2027-07', rev: 0, status: 'confirmado' }).ok);
    recusa(agir(b, { acao: 'mudar', id: 'R1@2027-06', rev: 0, proximos: true, dados: d({ mes: '2027-08' }) }), 400, /deixe o mês/);
    r = agir(b, { acao: 'mudar', id: 'R1@2027-06', rev: 0, proximos: true, dados: d({ mes: '2027-06', centavos: 2000 }) }); assert.ok(r.ok, r.erro);
    assert.deepStrictEqual(['2026-12', '2027-01', '2027-05', '2027-06', '2027-07', '2027-08'].map((m) => mes(b, m).lancamentos.map((x) => x.centavos)), [[1000], [1000], [1000], [2000], [1000], [2000]], 'os de trás iguais; o de julho, já confirmado, não dobra nem muda');
    /* vence dia 31: mudar só o valor em fevereiro (que mostra 28) não rebaixa os meses da frente; mudar o vencimento, sim (Codex #1524) */
    { const c = arq('c'); criar(c, { mes: '2027-01', vencimento: '2027-01-31' }, true);
      assert.ok(agir(c, { acao: 'mudar', id: 'R1@2027-02', rev: 0, proximos: true, dados: d({ mes: '2027-02', vencimento: '2027-02-28', centavos: 1100 }) }).ok);
      assert.deepStrictEqual(['2027-01', '2027-02', '2027-03'].map((m) => mes(c, m).lancamentos.map((x) => [x.vencimento, x.centavos])), [[['2027-01-31', 1000]], [['2027-02-28', 1100]], [['2027-03-31', 1100]]]);
      assert.ok(agir(c, { acao: 'mudar', id: 'R2@2027-04', rev: 0, proximos: true, dados: d({ mes: '2027-04', vencimento: '2027-04-10' }) }).ok);
      assert.strictEqual(mes(c, '2027-05').lancamentos[0].vencimento, '2027-05-10'); }
    /* parar em setembro */
    r = agir(b, { acao: 'parar', id: 'R2@2027-09', rev: 0 }); assert.ok(r.ok && !r.lancamento.repete, r.erro);
    assert.deepStrictEqual(['2027-09', '2027-10', '2028-01'].map((m) => mes(b, m).lancamentos.length), [1, 0, 0]);
    recusa(agir(b, { acao: 'parar', id: criar(b, {}).id, rev: 1 }), 400, /não se repete/);
    recusa(agir(b, { acao: 'mudar', id: criar(b, {}).id, rev: 1, proximos: true, dados: d() }), 400, /não se repete/);
    /* um comum que passa a repetir */
    const s = criar(b, { mes: '2029-01', descricao: 'Software' });
    r = agir(b, { acao: 'mudar', id: s.id, rev: 1, repete: true, dados: d({ mes: '2029-01', descricao: 'Software' }) });
    assert.ok(r.ok && r.lancamento.repete && mes(b, '2029-01').lancamentos.length === 1 && mes(b, '2029-02').lancamentos.length === 1);
    /* apagar e parar juntos */
    assert.ok(agir(b, { acao: 'apagar', id: r.lancamento.id, rev: 2, parar: true }).ok && mes(b, '2029-02').lancamentos.length === 0);

    /* ═══ D2 — a lista do que se repete, o fim, e mudar daqui em diante (23/12: "igual tem lá no jodda") ═══ */
  { const x = arq('rep');
    const vai = (p) => { const r = agir(x, p); assert.ok(r.ok, r.erro); return r.lancamento; };
    const l = vai({ acao: 'criar', pedido: 'pedido-rep-1', repete: true, ate: '2027-03', dados: d({ centavos: 100, status: 'confirmado', vencimento: '2026-12-31' }) });
    assert.deepStrictEqual(l.serie, { ate: '2027-03', trocada: false });
    assert.deepStrictEqual(['2027-03', '2027-04'].map((m) => mes(x, m).lancamentos.length), [1, 0], 'termina no mês marcado');
    let r = mes(x, '2026-12').recorrentes;
    assert.ok(r.length === 1 && r[0].centavos === 100 && r[0].dia === 31 && r[0].ate === '2027-03');
    assert.deepStrictEqual(r[0].abrir, { id: 'R1@2027-01', mes: '2027-01' }, 'abre o 1º mês em que ninguém mexeu, não o confirmado');
    assert.strictEqual(mes(x, '2026-11').recorrentes[0].de, '2026-12', 'o que começa depois também aparece');
    assert.deepStrictEqual(mes(x, '2027-04').recorrentes, [], 'o que já terminou não');
    /* só o fim: o mesmo modelo, e o confirmado não muda */
    vai({ acao: 'mudar', id: 'R1@2027-01', rev: 0, proximos: true, ate: null, ate_lido: '2027-03', dados: d({ centavos: 100, mes: '2027-01', vencimento: '2027-01-31' }) });
    r = mes(x, '2027-01').recorrentes;
    assert.ok(r.length === 1 && r[0].id === 'R1' && r[0].ate === null && r[0].abrir.id === 'R1@2027-02');
    /* o valor daqui em diante, com fim: modelo novo; os de trás como estavam */
    vai({ acao: 'mudar', id: 'R1@2027-02', rev: 0, proximos: true, ate: '2027-05', ate_lido: null, dados: d({ centavos: 150, mes: '2027-02', vencimento: '2027-02-28' }) });
    assert.deepStrictEqual(['2026-12', '2027-01', '2027-02', '2027-03', '2027-05', '2027-06'].map((m) => mes(x, m).lancamentos.map((y) => y.centavos)), [[100], [100], [150], [150], [150], []]);
    assert.strictEqual(mes(x, '2027-03').lancamentos[0].vencimento, '2027-03-31');
    /* o velho não volta a andar por cima do novo: a despesa contaria duas vezes */
    const jan = mes(x, '2027-01').lancamentos[0];
    assert.deepStrictEqual([jan.repete, jan.serie], [false, { ate: '2027-01', trocada: true }]);
    recusa(agir(x, { acao: 'mudar', id: jan.id, rev: jan.rev, proximos: true, ate: null, ate_lido: '2027-01', dados: d({ mes: '2027-01', centavos: 100, vencimento: '2027-01-31' }) }), 400, /trocado por outro/);
    recusa(agir(x, { acao: 'mudar', id: jan.id, rev: jan.rev, proximos: true, ate: '2027-02', ate_lido: '2027-01', dados: d({ mes: '2027-01', centavos: 777 }) }), 400, /trocado por outro/);
    /* o fim que não vale */
    const bruto = fs.readFileSync(x, 'utf8');
    recusa(agir(x, { acao: 'criar', pedido: 'pedido-rep-2', repete: true, ate: '2026-11', dados: d() }), 400, /do mês do lançamento em diante/);
    recusa(agir(x, { acao: 'criar', pedido: 'pedido-rep-3', repete: true, ate: '2027-13', dados: d() }), 400, /mês inválido/);
    assert.strictEqual(fs.readFileSync(x, 'utf8'), bruto);
    /* parar a partir de abril: nem abril nem depois; março fica, e a lista diz até quando */
    vai({ acao: 'apagar', parar: true, id: 'R2@2027-04', rev: 0 });
    assert.deepStrictEqual(['2027-03', '2027-04', '2027-05'].map((m) => mes(x, m).lancamentos.length), [1, 0, 0]);
    assert.strictEqual(mes(x, '2027-02').recorrentes.find((y) => y.id === 'R2').ate, '2027-03');
    assert.deepStrictEqual(mes(x, '2027-04').recorrentes, []);
    /* parado sem ter sido trocado: continuar repetindo volta */
    const z = arq('volta'); const c1 = criar(z, {}, true); const p1 = agir(z, { acao: 'parar', id: c1.id, rev: c1.rev }).lancamento;
    assert.deepStrictEqual([p1.repete, p1.serie], [false, { ate: '2026-12', trocada: false }]);
    assert.strictEqual(mes(z, '2026-12').recorrentes[0].abrir.id, c1.id, 'sem mês livre: abre o último');
    const v = agir(z, { acao: 'mudar', id: c1.id, rev: p1.rev, proximos: true, ate: null, ate_lido: '2026-12', dados: d() }); assert.ok(v.ok && v.lancamento.repete === true, v.erro);
    assert.strictEqual(mes(z, '2027-01').lancamentos.length, 1);
    /* Codex #1554: outro admin encerrou em março; o formulário de fevereiro, aberto antes, não faz a série voltar */
    const w = arq('dois'); criar(w, {}, true);
    assert.ok(agir(w, { acao: 'mudar', id: 'R1@2027-01', rev: 0, proximos: true, ate: '2027-03', ate_lido: null, dados: d({ mes: '2027-01' }) }).ok);
    const antesW = fs.readFileSync(w, 'utf8');
    for (const lido of [{ ate_lido: null }, {}]) recusa(agir(w, Object.assign({ acao: 'mudar', id: 'R1@2027-02', rev: 0, proximos: true, ate: null, dados: d({ mes: '2027-02', centavos: 5 }) }, lido)), 409, /recarregue/);
    assert.strictEqual(fs.readFileSync(w, 'utf8'), antesW);
    /* Codex #1554: o arquivo de antes do trocado_por: o modelo já trocado é reconhecido, o parado sem sucessor continua podendo voltar */
    const k = arq('velho'), c2 = criar(k, { centavos: 100 }, true);
    assert.ok(agir(k, { acao: 'mudar', id: 'R1@2027-02', rev: 0, proximos: true, dados: d({ mes: '2027-02', centavos: 200 }) }).ok);
    const jan2 = agir(k, { acao: 'status', id: 'R1@2027-01', rev: 0, status: 'confirmado' }).lancamento;
    { const j = JSON.parse(fs.readFileSync(k, 'utf8')); for (const r of j.recorrentes) delete r.trocado_por; fs.writeFileSync(k, JSON.stringify(j)); }
    recusa(agir(k, { acao: 'mudar', id: jan2.id, rev: jan2.rev, proximos: true, ate: null, ate_lido: '2027-01', dados: d({ mes: '2027-01', centavos: 100, status: 'confirmado' }) }), 400, /trocado por outro/);
    assert.strictEqual(mes(k, '2027-01').lancamentos[0].serie.trocada, true); assert.ok(c2.id && mes(k, '2027-02').lancamentos.length === 1); }

  /* ═══ E ═══ */
    const bom = fs.readFileSync(b, 'utf8');
    const rename = fs.renameSync; fs.renameSync = () => { const e = new Error('cheio'); e.code = 'ENOSPC'; throw e; };
    try { recusa(agir(b, { acao: 'criar', pedido: 'disco-cheio', dados: d() }), 500, /ENOSPC.*nada foi mudado/); } finally { fs.renameSync = rename; }
    assert.strictEqual(fs.readFileSync(b, 'utf8'), bom);
    assert.ok(agir(b, { acao: 'criar', pedido: 'disco-cheio', dados: d() }).ok, 'o mesmo pedido, depois que o disco voltou, entra');
    const outro = require('child_process').execFileSync(process.execPath, ['-e', 'const D=require(process.argv[1]);const C=require(process.argv[2]);process.stdout.write(String(D.doMes(process.argv[3],C.padrao(),"2027-08").lancamentos[0].centavos))', path.join(__dirname, '../lib/dre-lancamentos'), path.join(__dirname, '../lib/dre-config'), b]);
    assert.strictEqual(String(outro), '2000', 'outro processo (o reinício) lê o mesmo');
    const e = arq('e'); fs.mkdirSync(path.dirname(e));
    const mexe = (f) => { const x = JSON.parse(bom); f(x); return JSON.stringify(x); };
    for (const ruim of ['', '{', '[]', '{}', mexe((x) => { x.lancamentos[0].centavos = 1.5; }), mexe((x) => { x.lancamentos[1].id = x.lancamentos[0].id; }), mexe((x) => { x.recorrentes = []; }), mexe((x) => { x.seq = 1; }), mexe((x) => { delete x.lancamentos[0].apagado; })]) {
      fs.writeFileSync(e, ruim);
      recusa(DL.doMes(e, cfg, '2026-12'), 500, /estragado/);
      recusa(agir(e, { acao: 'criar', pedido: 'estragado-1', dados: d() }), 500, /nada foi gravado/);
      assert.strictEqual(fs.readFileSync(e, 'utf8'), ruim);
    } }

  /* ═══ H ═══ os nomes já usados */
  {
    const h = arq('h'); fs.mkdirSync(path.dirname(h), { recursive: true });
    const nomes = (m) => mes(h, m || '2026-12').nomes;
    assert.deepStrictEqual(nomes(), [], 'sem lançamento, sem sugestão');
    criar(h, { descricao: 'Faxina geral', categoria: 'outras-despesas-operacionais', fornecedor: 'Maria', mes: '2026-10' });
    for (const m of ['2026-07', '2026-08']) criar(h, { descricao: 'Contador', categoria: 'honorarios-contabeis', mes: m });
    criar(h, { descricao: '  FAXÍNA   GERAL ', categoria: 'limpeza-e-faxina', fornecedor: 'Maria S', mes: '2026-12' });
    criar(h, { descricao: 'faxina geral', categoria: 'aluguel', fornecedor: 'Velha', mes: '2026-11' });
    criar(h, { descricao: 'Aluguel', fornecedor: 'Dono', mes: '2026-09' }, true);
    assert.ok(agir(h, { acao: 'status', id: 'R1@2026-10', rev: 0, status: 'confirmado' }).ok, 'o mês confirmado do que se repete');
    criar(h, { descricao: 'Saque', categoria: 'retirada-de-lucro', socio: 'um', mes: '2026-12' });
    criar(h, { descricao: 'DAS 11/2026', categoria: 'simples-nacional-das', mes: '2026-11' });
    const some = criar(h, { descricao: 'Errado', mes: '2026-12' });
    assert.ok(agir(h, { acao: 'apagar', id: some.id, rev: some.rev }).ok);
    const quer = [{ descricao: 'FAXÍNA GERAL', fornecedor: 'Maria S', categoria: 'limpeza-e-faxina', socio: null, vezes: 3 }, { descricao: 'Contador', fornecedor: '', categoria: 'honorarios-contabeis', socio: null, vezes: 2 },
      { descricao: 'Saque', fornecedor: '', categoria: 'retirada-de-lucro', socio: 'um', vezes: 1 }, { descricao: 'Aluguel', fornecedor: 'Dono', categoria: 'aluguel', socio: null, vezes: 1 }];
    assert.deepStrictEqual(nomes(), quer, 'um por nome, com o do uso mais recente; o mais usado primeiro, depois o mais novo; a guia, o apagado e cada mês do que se repete ficam de fora');
    assert.deepStrictEqual(nomes('2027-06'), quer, 'são os de todos os meses, em qualquer mês que se abra');
    assert.deepStrictEqual(mes(h, '2027-06', Object.assign({}, cfg, { categorias: cfg.categorias.filter((c) => c.id !== 'retirada-de-lucro' && c.id !== 'limpeza-e-faxina') })).nomes, [{ descricao: 'faxina geral', fornecedor: 'Velha', categoria: 'aluguel', socio: null, vezes: 2 }, quer[1], quer[3]], 'a categoria que saiu da configuração não é sugerida: vale o uso mais recente numa que existe');
    /* o que se repete: criado por engano e apagado desde o 1º mês, some; o nome mudado só num mês aparece; o modelo trocado não dobra o mesmo nome */
    { const e = arq('h3'); fs.mkdirSync(path.dirname(e), { recursive: true });
      const errado = criar(e, { descricao: 'Engano', fornecedor: 'Ninguém', mes: '2026-12' }, true);
      assert.deepStrictEqual(mes(e, '2026-12').nomes.map((x) => x.descricao), ['Engano']);
      assert.ok(agir(e, { acao: 'apagar', id: errado.id, rev: errado.rev, parar: true }).ok);
      assert.deepStrictEqual([mes(e, '2026-12').nomes, mes(e, '2027-03').lancamentos], [[], []], 'apagado com "nem este nem os próximos": não sobra sugestão');
      const so = criar(e, { descricao: 'Seguro', mes: '2026-12' }, true);
      assert.ok(agir(e, { acao: 'apagar', id: so.id, rev: so.rev }).ok);
      assert.deepStrictEqual([mes(e, '2026-12').nomes.map((x) => [x.descricao, x.vezes]), mes(e, '2027-01').lancamentos.length], [[['Seguro', 1]], 1], 'apagado só o 1º mês: os próximos continuam, e o nome também');
      criar(e, { descricao: 'Internet', mes: '2026-10' }, true);
      const nov = mes(e, '2026-11').lancamentos[0];
      assert.ok(agir(e, { acao: 'mudar', id: nov.id, rev: nov.rev, dados: d({ descricao: 'Internet com multa', mes: '2026-11' }) }).ok);
      for (const m of ['2026-12', '2027-01']) assert.ok(agir(e, { acao: 'status', id: mes(e, m).lancamentos[0].id, rev: 0, status: 'confirmado' }).ok);
      assert.deepStrictEqual(mes(e, '2026-12').nomes.map((x) => [x.descricao, x.vezes]), [['Internet', 1], ['Seguro', 1], ['Internet com multa', 1]], 'três meses guardados com o mesmo nome contam uma vez; o nome de um mês só aparece'); }
    const muitos = arq('h2'); fs.mkdirSync(path.dirname(muitos), { recursive: true });
    for (let i = 0; i < 305; i++) criar(muitos, { descricao: 'Conta ' + String(i).padStart(3, '0'), mes: '2026-12' });
    const l = mes(muitos, '2026-12').nomes; assert.deepStrictEqual([l.length, l[0].descricao, l[299].descricao], [300, 'Conta 000', 'Conta 299'], 'no máximo 300, em ordem que não muda');
  }

  /* ═══ F ═══ */
  const RD = require('../lib/checkout/rotas-dre');
  const marca = { LOGO: 'data:image/png;base64,AA', PREFIXO: '/g', NOME: 'Empresa G' };
  const montar = (o) => RD.criar(Object.assign({ prefixo: '/g', marca, CACHE_DIR: path.join(dir, 'f'), ligado: true, agora: () => Date.parse('2027-01-01T01:00:00Z'),
    json: (res, st, c) => { res.st = st; res.corpo = c; }, readBody: async (q) => q.corpo, validarSessao: (c) => c || null, souAdmin: (x) => x === 'chefe', lerChaveAdmin: () => '' }, o || {}));
  const ped = async (r, method, p, cookie, corpo, headers) => { const u = new URL('http://x/g' + p); const res = { writeHead(st, h) { this.st = st; this.h = h; }, end(t) { this.texto = t; } };
    await r({ headers: Object.assign({ cookie, host: 'x' }, headers), corpo }, res, u, method); return res; };
  const log = console.log, logs = []; console.log = (t) => logs.push(String(t));
  try {
    const rota = montar(), novo = { acao: 'criar', pedido: 'pela-rota-1', dados: d({ descricao: 'Segredo', centavos: 123456 }) };
    for (const [r, quem] of [[rota, 'estoquista'], [rota, null], [montar({ ligado: false }), 'chefe']]) {
      const t = await ped(r, 'GET', '/dre-lancamentos', quem); assert.deepStrictEqual([t.st, t.h.Location, t.texto], [302, '/g/painel', undefined]);
      assert.deepStrictEqual([(await ped(r, 'GET', '/dre-lancamentos-ler', quem)).corpo, (await ped(r, 'POST', '/dre-lancamentos-gravar', quem, novo)).corpo], [{ error: 'not found' }, { error: 'not found' }]);
    }
    assert.ok(!fs.existsSync(path.join(dir, 'f')));
    assert.strictEqual((await ped(rota, 'POST', '/dre-lancamentos-gravar', 'chefe', novo, { origin: 'https://outro.site' })).st, 403);
    let x = await ped(rota, 'POST', '/dre-lancamentos-gravar', 'chefe', novo); assert.deepStrictEqual([x.st, x.corpo.lancamento.criado_por], [200, 'chefe']);
    x = await ped(rota, 'GET', '/dre-lancamentos-ler', 'chefe');
    assert.deepStrictEqual([x.st, x.corpo.mes, x.corpo.lancamentos.length, x.corpo.categorias.length], [200, '2026-12', 1, cfg.categorias.length + 21], 'sem mês: o de São Paulo (01/01 à 01h UTC ainda é dezembro)');
    assert.strictEqual((await ped(rota, 'GET', '/dre-lancamentos-ler?mes=', 'chefe')).st, 400);
    assert.strictEqual((await ped(rota, 'GET', '/dre-lancamentos-gravar', 'chefe')).st, 405);
    assert.ok((await ped(rota, 'GET', '/dre-lancamentos', 'chefe')).texto.includes('Empresa G'));
    fs.writeFileSync(DC.arquivo(path.join(dir, 'f')), '{');
    assert.strictEqual((await ped(rota, 'GET', '/dre-lancamentos-ler', 'chefe')).st, 500, 'configuração estragada: erro, não categorias de fábrica');
    assert.strictEqual((await ped(rota, 'POST', '/dre-lancamentos-gravar', 'chefe', Object.assign({}, novo, { pedido: 'pela-rota-2' }))).st, 500);
    assert.ok(logs.length === 1 && !/Segredo|1234/.test(logs[0]), 'o log não leva o texto nem o valor');
  } finally { console.log = log; }

  /* ═══ G ═══ */
  const js = (t) => t.slice(t.indexOf('<script>') + 8, t.lastIndexOf('</script>'));
  new Function(js(fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'dre-lancamentos.html'), 'utf8')));
  const html = require('../lib/checkout/painel/dre-lancamentos').renderizar(marca), pedidos = [];
  const doc = { getElementById: () => ({ textContent: '', className: '' }), addEventListener() {} };
  const centavos = new Function('document', 'window', 'location', 'history', 'fetch', js(html) + '\nreturn centavos;')(doc, { addEventListener() {} }, { search: '?k=segredo', pathname: '/g/dre-lancamentos' }, { replaceState() {} }, (u, o) => { pedidos.push([u, o.headers['x-admin-key']]); return new Promise(() => {}); });
  assert.deepStrictEqual(['1.234,56', '1234,5', 'R$ 90', '0,07', '12.500', '1.234.567,89', '19,99'].map(centavos), [123456, 123450, 9000, 7, 1250000, 123456789, 1999]);
  assert.deepStrictEqual(['', '1.5', '1,234.56', '12,345', '-5', 'abc', '1.23,4', '1 234.5'].map(centavos), Array(8).fill(null), 'o que deixa dúvida não vira valor');
  assert.deepStrictEqual(pedidos, [['/g/dre-lancamentos-ler', 'segredo']]);
  /* H na tela: o nome de antes devolve a grafia e só o que está VAZIO; a categoria e o sócio que o formulário não oferece não entram */
  { const { doNome, doFornecedor, livre, porNome } = new Function('document', 'window', 'location', 'history', 'fetch', js(html) + '\nreturn { doNome, doFornecedor, livre, porNome };')(doc, { addEventListener() {} }, { search: '', pathname: '/g/dre-lancamentos' }, { replaceState() {} }, () => new Promise(() => {}));
    const N = [{ descricao: 'Faxina do galpão', fornecedor: 'Maria', categoria: 'limpeza-e-faxina', socio: null }, { descricao: 'Saque', fornecedor: '', categoria: 'retirada-de-lucro', socio: 'um' }];
    const tem = (o) => Object.assign({ categoria: '', fornecedor: '', socio: '', categorias: ['limpeza-e-faxina', 'retirada-de-lucro', 'aluguel'], socios: ['um'] }, o);
    assert.deepStrictEqual(doNome(N, '  faxina  DO galpao ', tem()), { descricao: 'Faxina do galpão', categoria: 'limpeza-e-faxina', fornecedor: 'Maria', socio: null });
    assert.deepStrictEqual(doNome(N, 'Faxina do galpão', tem({ categoria: 'aluguel', fornecedor: 'Outra' })), { descricao: 'Faxina do galpão', categoria: null, fornecedor: null, socio: null }, 'o que a pessoa já escolheu não é trocado');
    assert.deepStrictEqual(doNome(N, 'saque', tem()), { descricao: 'Saque', categoria: 'retirada-de-lucro', fornecedor: '', socio: 'um' }, 'o de antes não tinha fornecedor: vem vazio, pra tirar o que a tela tinha posto');
    assert.strictEqual(doNome(N, 'saque', tem({ fornecedor: 'Escrito à mão' })).fornecedor, null, 'o fornecedor escrito à mão fica');
    assert.deepStrictEqual(doNome(N, 'saque', tem({ socios: [] })).socio, null, 'o sócio desativado não entra');
    assert.deepStrictEqual(doNome(N, 'saque', tem({ categoria: 'retirada-de-lucro' })).socio, null, 'sem pôr a categoria, não põe o sócio');
    assert.deepStrictEqual(doNome(N, 'saque', tem({ socio: 'dois', socios: ['um', 'dois'] })).socio, null, 'o sócio já escolhido fica');
    assert.deepStrictEqual(doNome(N, 'Faxina do galpão', tem({ categorias: ['aluguel'] })).categoria, null, 'a categoria que o formulário não oferece não entra');
    assert.deepStrictEqual([doNome(N, 'Faxina', tem()), doNome(N, '', tem()), doNome(N, '   ', tem()), doNome(undefined, 'Saque', tem()), doNome([{ descricao: '', fornecedor: '', categoria: 'aluguel', socio: null }], '', tem())], [null, null, null, null, null], 'só o nome inteiro igual; o vazio não casa com nada');
    assert.deepStrictEqual([doFornecedor(N, ' MARIA '), doFornecedor(N, 'Mari'), doFornecedor(N, ''), doFornecedor(undefined, 'Maria')], ['Maria', null, null, null], 'o vazio não casa com o lançamento sem fornecedor');
    assert.deepStrictEqual([livre({ categoria: 'aluguel' }, 'categoria', 'aluguel'), livre({ categoria: 'aluguel' }, 'categoria', 'seguros'), livre({}, 'categoria', 'aluguel'), livre(undefined, 'categoria', 'aluguel'), livre({ categoria: '' }, 'categoria', ''), livre({ categoria: 'aluguel' }, 'fornecedor', 'aluguel')],
      ['', 'seguros', 'aluguel', 'aluguel', '', 'aluguel'], 'o que a tela preencheu e ninguém mexeu conta como vazio; o que a pessoa trocou, não');
    /* 02/01/2027 — a categoria pelo que se escreveu, e o campo de digitar pra achar. O dono: "to procurando internet. não sei onde marcar" */
    { const { pelaPalavra, acharNaLista, porNome: pn } = new Function('document', 'window', 'location', 'history', 'fetch', js(html) + '\nreturn { pelaPalavra, acharNaLista, porNome };')(doc, { addEventListener() {} }, { search: '', pathname: '/g/dre-lancamentos' }, { replaceState() {} }, () => new Promise(() => {}));
      const C = require('../lib/dre-config').padrao().categorias.filter((c) => c.tipo === 'despesa' || c.tipo === 'receita'), id = (nome) => C.find((c) => c.nome === nome).id, pp = (t) => pelaPalavra(C, t);
      assert.deepStrictEqual(['Internet', 'internet da vivo', 'INTERNET fibra', 'Telefone fixo', 'conta de telefones'].map(pp), Array(5).fill(id('Telefone e Internet')), 'a palavra do nome da categoria, sem diferença de maiúscula nem de plural');
      assert.deepStrictEqual(['Faxina', 'Aluguel do galpão', 'conta de agua', 'Energia', 'Seguro do galpão', 'Contador: honorários contábeis'].map(pp), ['Limpeza e Faxina', 'Aluguel', 'Água e Saneamento', 'Energia Elétrica', 'Seguros', 'Honorários Contábeis'].map(id), 'sem acento também');
      assert.deepStrictEqual(['Honorários', 'Vale', 'internet e aluguel', 'Outras despesas', 'Taxa do banco', 'Serviço de limpeza do ar', 'net', 'xyz', '', '   '].map(pp).map((x, i) => (i === 5 ? x === id('Limpeza e Faxina') : x)), [null, null, null, null, null, true, null, null, null, null],
        'palavra de duas categorias não escolhe nenhuma; palavra que não diz nada, curta ou que não existe, também não');
      assert.deepStrictEqual([pelaPalavra(undefined, 'Internet'), pelaPalavra([], 'Internet')], [null, null]);
      /* no formulário: vale só sem nome de antes e com a categoria vazia (ou posta pela tela); a que a pessoa escolheu fica */
      const N2 = [{ descricao: 'Internet', fornecedor: 'Operadora', categoria: 'aluguel', socio: null }], ti = id('Telefone e Internet'), tem2 = (o) => Object.assign({ categoria: '', fornecedor: '', socio: '', categorias: C.map((c) => c.id), socios: [], cats: C }, o);
      assert.deepStrictEqual(pn([], 'Internet', tem2(), {}), { grafia: null, por: { categoria: ti } });
      assert.deepStrictEqual(pn(N2, 'Internet', tem2(), {}), { grafia: 'Internet', por: { categoria: 'aluguel', fornecedor: 'Operadora' } }, 'o nome já usado manda: a pessoa já disse onde ele vai');
      assert.deepStrictEqual(pn([], 'Internet', tem2({ categoria: 'aluguel' }), {}), { grafia: null, por: {} }, 'a categoria que a pessoa escolheu não é trocada');
      assert.deepStrictEqual(pn([], 'Faxina', tem2({ categoria: ti }), { categoria: ti }), { grafia: null, por: { categoria: id('Limpeza e Faxina') } }, 'a que a tela pôs acompanha o que se escreve');
      assert.deepStrictEqual(pn([], 'Coisa nova', tem2({ categoria: ti }), { categoria: ti }), { grafia: null, por: { categoria: '' } }, 'e sai quando o nome deixa de dizer');
      assert.deepStrictEqual(pn([], 'Internet', tem2({ cats: C.filter((c) => c.id !== ti) }), {}), { grafia: null, por: {} }, 'a categoria que o formulário não oferece não entra');
      /* digitar pra achar: o que fica à vista, e a única que sobra */
      const O = C.map((c) => ({ valor: c.id, texto: c.nome })), ach = (t) => { const r = acharNaLista(O, t); return [[...r.ficam].length, r.unica, r.nada]; };
      assert.deepStrictEqual([ach(''), ach('   '), ach('inter'), ach('INTERNET'), ach('agua'), ach('honor'), ach('hon jur'), ach('zzz')],
        [[O.length, null, false], [O.length, null, false], [1, ti, false], [1, ti, false], [1, id('Água e Saneamento'), false], [2, null, false], [1, id('Honorários Jurídicos'), false], [O.length, null, true]], 'um pedaço do nome, sem acento; nada achado devolve a lista inteira e diz');
      assert.deepStrictEqual([...acharNaLista(O, 'vale').ficam].sort(), [id('Vale Refeição / Alimentação'), id('Vale Transporte')].sort());
      /* no formulário de verdade (a lista e os campos de mentira): a única que sobra é escolha da PESSOA — inclusive quando é a que a tela já tinha posto (Codex, PR #2838) */
      const els2 = {}, el2 = (i) => els2[i] || (els2[i] = { id: i, hidden: false, textContent: '', value: '', title: '', classes: new Set(), classList: { toggle(c, liga) { if (liga) els2[i].classes.add(c); else els2[i].classes.delete(c); } } });
      const ops = [{ value: '', textContent: 'escolha…', hidden: false }].concat(C.map((c) => ({ value: c.id, textContent: c.nome, hidden: false }))), grupo = { hidden: false, children: ops.slice(1) }, sel = { options: ops, value: '', querySelectorAll: () => [grupo] };
      const campos = { descricao: { value: '' }, categoria: sel, fornecedor: { value: '' }, socio: { value: '', options: [] }, repete: null, proximos: null };
      el2('form').elements = campos; const busca = el2('acha-categoria');
      const T = new Function('document', 'window', 'location', 'history', 'fetch', js(html) + '\nreturn { acharCategoria, usarNome, poe: (d) => { D = d; aberto = { arquivos: [] }; mexeu = false; }, ver: () => ({ auto: aberto.auto, mexeu }) };')({ getElementById: el2, addEventListener() {}, querySelectorAll: () => [] }, { addEventListener() {} }, { search: '', pathname: '/g/dre-lancamentos' }, { replaceState() {} }, () => new Promise(() => {}));
      T.poe({ categorias: C, socios: [], nomes: [] }); const escreve = (t) => { campos.descricao.value = t; T.usarNome(false); }, acha = (t) => { busca.value = t; T.acharCategoria(busca); }, avista = () => ops.filter((o) => o.value && !o.hidden).map((o) => o.value);
      escreve('Internet'); assert.deepStrictEqual([sel.value, T.ver().auto.categoria, T.ver().mexeu], [ti, ti, false], 'o nome sugere, e a sugestão é da tela');
      acha('internet'); assert.deepStrictEqual([sel.value, 'categoria' in T.ver().auto, T.ver().mexeu, avista()], [ti, false, true, [ti]], 'a busca confirma a mesma: passa a ser da pessoa');
      escreve('Aluguel do galpão'); assert.strictEqual(sel.value, ti, 'e o nome novo não a troca');
      /* a busca que troca; a que deixa duas não escolhe; a que não acha devolve a lista e avisa */
      acha('agua'); assert.deepStrictEqual([sel.value, avista()], [id('Água e Saneamento'), [id('Água e Saneamento')]]);
      acha('honor'); assert.deepStrictEqual([sel.value, avista().sort(), grupo.hidden], [id('Água e Saneamento'), [id('Água e Saneamento'), id('Honorários Contábeis'), id('Honorários Jurídicos')].sort(), false], 'a escolhida nunca some da lista');
      acha('zzz'); assert.deepStrictEqual([sel.value, avista().length, busca.classes.has('nada'), !!busca.title], [id('Água e Saneamento'), C.length, true, true]);
      acha(''); assert.deepStrictEqual([avista().length, busca.classes.has('nada'), busca.title], [C.length, false, '']);
      /* com a lista filtrada, a categoria que o NOME põe fica à vista */
      T.poe({ categorias: C, socios: [], nomes: [] }); sel.value = ''; campos.descricao.value = ''; acha('honor'); assert.deepStrictEqual([sel.value, avista().length], ['', 2]);
      escreve('Internet'); assert.deepStrictEqual([sel.value, avista().includes(ti), avista().length, T.ver().auto.categoria], [ti, true, 3, ti], 'a do nome aparece na lista filtrada, e continua sendo da tela');
      /* e o filtro que sobrou no campo não escolhe por cima do nome: a pessoa achou "agua", voltou a lista pra "escolha…" e escreveu o nome */
      T.poe({ categorias: C, socios: [], nomes: [] }); campos.descricao.value = ''; sel.value = ''; acha('agua'); sel.value = ''; escreve('Internet'); assert.deepStrictEqual([sel.value, avista().sort()], [ti, [id('Água e Saneamento'), ti].sort()]);
      grupo.children = []; acha('honor'); assert.strictEqual(grupo.hidden, true, 'o grupo sem nada à vista some'); }
    /* o formulário inteiro, passo a passo: o que a tela pôs acompanha o nome; o que a pessoa pôs fica */
    { const F = 'Faxina do galpão', fax = { categoria: 'limpeza-e-faxina', fornecedor: 'Maria', socio: '' };
      assert.deepStrictEqual(porNome(N, F, tem(), {}), { grafia: F, por: { categoria: 'limpeza-e-faxina', fornecedor: 'Maria' } }, 'tudo vazio: entra o do nome; o sócio que já está vazio não é mexido');
      assert.deepStrictEqual(porNome(N, F, tem(fax), fax), { grafia: F, por: {} }, 'o mesmo nome de novo: nada muda');
      assert.deepStrictEqual(porNome(N, 'saque', tem(fax), fax), { grafia: 'Saque', por: { categoria: 'retirada-de-lucro', fornecedor: '', socio: 'um' } }, 'outro nome de antes: a categoria troca e a Maria sai');
      assert.deepStrictEqual(porNome(N, 'Aluguel novo', tem(fax), fax), { grafia: null, por: { categoria: '', fornecedor: '' } }, 'nome que não é de antes: o que a tela pôs sai');
      assert.deepStrictEqual(porNome(N, 'Aluguel novo', tem({ categoria: 'retirada-de-lucro', socio: 'um' }), { categoria: 'retirada-de-lucro', socio: 'um' }), { grafia: null, por: { categoria: '', socio: '' } }, 'e o sócio que a tela pôs também');
      assert.deepStrictEqual(porNome(N, 'Aluguel novo', tem(fax), {}), { grafia: null, por: {} }, 'o lançamento aberto pra mudar: nada é da tela, nada sai');
      assert.deepStrictEqual(porNome(N, 'Aluguel novo', tem({ categoria: 'aluguel', fornecedor: 'Maria', socio: '' }), fax), { grafia: null, por: { fornecedor: '' } }, 'a categoria que a pessoa trocou fica; o fornecedor da tela sai');
      assert.deepStrictEqual(porNome(N, 'saque', tem({ categoria: 'limpeza-e-faxina', fornecedor: 'Escrito à mão', socio: '' }), fax), { grafia: 'Saque', por: { categoria: 'retirada-de-lucro', socio: 'um' } }, 'o fornecedor escrito à mão fica');
      assert.deepStrictEqual(porNome(N, F, tem({ categoria: 'retirada-de-lucro', fornecedor: '', socio: 'um' }), { categoria: 'retirada-de-lucro', socio: 'um' }), { grafia: F, por: { categoria: 'limpeza-e-faxina', fornecedor: 'Maria', socio: '' } }, 'do saque pra faxina: o sócio da tela sai');
      assert.deepStrictEqual(porNome(N, F, tem({ categoria: 'aluguel', fornecedor: '', socio: '', categorias: ['aluguel'] }), { categoria: 'aluguel' }), { grafia: F, por: { categoria: '', fornecedor: 'Maria' } }, 'o nome de antes numa categoria que o formulário não oferece: a da tela sai, não fica a do nome anterior');
      assert.deepStrictEqual(porNome(N, 'saque', tem({ categoria: 'aluguel' }), {}), { grafia: 'Saque', por: {} }, 'com a categoria da pessoa, o sócio não entra e o fornecedor vazio não muda');
      assert.deepStrictEqual(porNome(undefined, F, tem(fax), undefined), { grafia: null, por: {} }, 'sem lista e sem nada da tela: nada'); }
    for (const t of ['for (const c of Object.keys(r.por)) f[c].value = a[c] = r.por[c];', 'if (grafia && r.grafia) f.descricao.value = r.grafia;', "fornecedor: f.fornecedor.value.trim(), socio: f.socio.value, categorias: valores(f.categoria), socios: valores(f.socio), cats: D.categorias.filter((c) => ['despesa', 'receita'].includes(c.tipo) && valores(f.categoria).includes(c.id)) }, a);", "if (ev.target.id === 'acha-categoria') { acharCategoria(ev.target); return; }", '<input type="search" id="acha-categoria" placeholder="digite pra achar…"', 'list="nomes-descricao"', 'list="nomes-fornecedor"', '<datalist id="nomes-descricao">', '<datalist id="nomes-fornecedor">', "ev.target.name === 'descricao') usarNome(true)", "ev.target.name === 'descricao') usarNome(false)"]) assert.ok(html.includes(t), 'a tela perdeu: ' + t);
  }
  /* (01/01/2027) a marca do que se repete fica ao lado do NOME, não perdida na linha de baixo */
  { const T2 = new Function('document', 'window', 'location', 'history', 'fetch', js(html) + '\nreturn { linha, por: (d) => { D = d; } };')(doc, { addEventListener() {} }, { search: '', pathname: '/g/dre-lancamentos' }, { replaceState() {} }, () => new Promise(() => {}));
    T2.por({ categorias: cfg.categorias, socios: [] });
    const it = (o) => T2.linha(Object.assign({ id: 'L1', rev: 1, categoria: 'aluguel', socio: null, fornecedor: 'Dono', descricao: 'Aluguel', centavos: 100, mes: '2027-01', vencimento: null, status: 'previsto', obs: '', anexos: [], historico: [], apagado: null }, o));
    const marca = '<div class="nome">Aluguel <span class="rep" title="Repete todo mês">↻\u00a0todo\u00a0mês</span></div>';
    assert.ok(it({ repete: true }).includes(marca) && it({ serie: { trocada: true } }).includes(marca), 'o que se repete (e o que foi trocado dali em diante) leva a marca no nome');
    assert.ok(it({}).includes('<div class="nome">Aluguel</div>') && it({ serie: { trocada: false } }).includes('<div class="nome">Aluguel</div>') && !it({}).includes('class="rep"'), 'o avulso não leva');
    assert.ok(it({ repete: true }).includes('<div class="sub">Dono</div>') && !/class="sub">[^<]*todo/.test(it({ repete: true })), 'e não se repete na linha de baixo');
    assert.ok(/\.item \.rep\{[^}]*color:var\(--girassol\)[^}]*white-space:nowrap/.test(html), 'a marca tem a cor da casa e não quebra no meio'); }
  /* trocando de mês na internet lenta: a lista velha não abre nem confirma nada; ‹‹ anda dois meses; a resposta atrasada não entra; a falha volta */
  { const els = {}, espera = [];
    const el = (id) => els[id] || (els[id] = { id, textContent: '', className: '', innerHTML: '', hidden: false, inert: false, disabled: false, setAttribute() {}, querySelector: () => null, append() {}, prepend() {} });
    const item = (id) => ({ id, rev: 1, categoria: 'aluguel', socio: null, fornecedor: '', descricao: 'x', centavos: 1, mes: '2026-12', vencimento: null, status: 'previsto', obs: '', anexos: [], historico: [], apagado: null });
    const resp = (m) => ({ ok: true, status: 200, json: async () => ({ ok: true, mes: m, lancamentos: [item('L-' + m)], apagados: [], totais: { despesa: { previsto: 1, confirmado: 0 }, receita: { previsto: 0, confirmado: 0 }, retirada: { previsto: 0, confirmado: 0 } }, recorrentes: [], categorias: cfg.categorias, socios: [] }) });
    const volta = () => new Promise((s) => setImmediate(s));
    const T1 = new Function('document', 'window', 'location', 'history', 'fetch', js(html) + '\nreturn { acao, ver: () => ({ mes, aberto, alvo }) };')({ getElementById: el, addEventListener() {}, querySelectorAll: () => [] }, { addEventListener() {} }, { search: '', pathname: '/g/dre-lancamentos' }, { replaceState() {} }, (u, o) => new Promise((ok, nao) => espera.push({ u, o, ok, nao })));
    espera[0].ok(resp('2026-12')); await volta();
    assert.ok(T1.ver().mes === '2026-12' && !els.lista.inert && !els.novo.disabled);
    T1.acao('antes'); T1.acao('antes');
    assert.deepStrictEqual(espera.slice(1).map((x) => x.u.split('=')[1]), ['2026-11', '2026-10'], '‹‹ anda dois meses');
    T1.acao('abrir', 'L-2026-12'); T1.acao('confirmar', 'L-2026-12'); T1.acao('novo');
    assert.ok(T1.ver().aberto === null && espera.length === 3 && els.lista.inert && els.novo.disabled && els.mes.textContent === 'out/2026', 'carregando: nada abre nem grava');
    espera[2].ok(resp('2026-10')); await volta(); espera[1].ok(resp('2026-11')); await volta();
    assert.ok(T1.ver().mes === '2026-10' && T1.ver().alvo === null && !els.lista.inert && !els.novo.disabled, 'a resposta atrasada não entra');
    T1.acao('depois'); espera[3].nao(new Error('caiu')); await volta();
    assert.ok(T1.ver().mes === '2026-10' && els.mes.textContent === 'out/2026' && !els.lista.inert && /Não carregou/.test(els.msg.textContent), 'falhou: continua no mês que está na tela'); }
  /* salvou o lançamento, o anexo não subiu E a lista não atualizou: o arquivo escolhido continua no formulário do lançamento salvo, e salvar
     de novo manda só ele, com o id e a rev que o servidor devolveu (Codex #1534) */
  { const els = {}, espera = [], volta = () => new Promise((s) => setImmediate(s));
    const el = (id) => els[id] || (els[id] = { id, textContent: '', className: '', innerHTML: '', hidden: false, inert: false, disabled: false, value: '', setAttribute() {}, querySelector: () => null, append() {}, prepend() {} });
    const campo = (value) => ({ value, checked: false, focus() {} });
    el('form').elements = { descricao: campo('Energia'), valor: campo('10'), categoria: campo('aluguel'), socio: campo(''), fornecedor: campo(''), mm: campo('12'), aa: campo('2026'), vencimento: campo(''), confirmado: campo(''), obs: campo(''), repete: campo('') };
    const resp = (st, j) => ({ ok: st === 200, status: st, json: async () => j }), zero = { previsto: 0, confirmado: 0 };
    const t = new Function('document', 'window', 'location', 'history', 'fetch', 'confirm', js(html) + '\nreturn { acao, salvar, ver: () => aberto };')({ getElementById: el, addEventListener() {}, querySelectorAll: () => [] }, { addEventListener() {} }, { search: '', pathname: '/g/dre-lancamentos' }, { replaceState() {} }, (u, o) => new Promise((ok, nao) => espera.push({ u, o, ok, nao })), () => true);
    espera[0].ok(resp(200, { ok: true, mes: '2026-12', lancamentos: [], apagados: [], totais: { despesa: zero, receita: zero, retirada: zero }, recorrentes: [], categorias: cfg.categorias, socios: [], tipos_anexo: { nf: 'NF', outro: 'Outro' } })); await volta();
    t.acao('novo'); const arquivo = { name: 'nota.pdf', size: 9 }; t.ver().arquivos.push({ arquivo, tipo: 'nf' });
    t.salvar(); espera[1].ok(resp(200, { ok: true, lancamento: { id: 'L7', rev: 1, categoria: 'aluguel', socio: null, fornecedor: '', descricao: 'Energia', centavos: 1000, mes: '2026-12', vencimento: null, status: 'previsto', obs: '', anexos: [], historico: [], apagado: null } })); await volta(); await volta();
    assert.ok(/dre-anexo-enviar$/.test(espera[2].u)); espera[2].nao(new Error('caiu')); await volta(); await volta();
    assert.ok(/dre-lancamentos-ler/.test(espera[3].u)); espera[3].nao(new Error('caiu')); await volta(); await volta();
    assert.ok(t.ver() && t.ver().id === 'L7' && t.ver().arquivos.length === 1 && t.ver().arquivos[0].arquivo === arquivo, 'o arquivo escolhido continua no formulário');
    assert.ok(/"nota.pdf" não subiu.*também não atualizou/.test(els['msg-form'].textContent), els['msg-form'].textContent);
    t.salvar();
    assert.ok(espera.length === 5 && /dre-anexo-enviar$/.test(espera[4].u) && espera[4].o.body === arquivo, 'salvar de novo manda só o arquivo');
    assert.deepStrictEqual(JSON.parse(decodeURIComponent(espera[4].o.headers['x-dre-anexo'])), { id: 'L7', rev: 1, tipo: 'nf', nome: 'nota.pdf' }); }
  /* ↻ Repetem: a lista soma o mês da tela; tocar abre o mês em que ainda dá pra mudar, já "de lá em diante"; o fim vai no pedido */
  { const els = {}, espera = [], volta = () => new Promise((s) => setImmediate(s));
    const el = (id) => els[id] || (els[id] = { id, textContent: '', className: '', innerHTML: '', hidden: false, inert: false, disabled: false, value: '', setAttribute(k, v) { this[k] = v; }, querySelector: () => null, append() {}, prepend() {} });
    const item = { id: 'R1@2027-01', rev: 0, categoria: 'aluguel', socio: null, fornecedor: '', descricao: 'Galpão', centavos: 100, mes: '2027-01', ocorre: '2027-01', recorrente: 'R1', repete: true, serie: { ate: null, trocada: false }, vencimento: null, status: 'previsto', obs: '', anexos: [], historico: [], apagado: null };
    const rec = (o) => Object.assign({ id: 'R1', categoria: 'aluguel', socio: null, fornecedor: '', descricao: 'Galpão', centavos: 100, obs: '', dia: 5, de: '2026-12', ate: null, abrir: { id: 'R1@2027-01', mes: '2027-01' } }, o), zero = { previsto: 0, confirmado: 0 };
    const resp = (m, ls) => ({ ok: true, status: 200, json: async () => ({ ok: true, mes: m, lancamentos: ls, apagados: [], totais: { despesa: zero, receita: zero, retirada: zero }, recorrentes: [rec(), rec({ id: 'R2', descricao: 'Seguro', centavos: 5000, de: '2027-03', abrir: { id: 'R2@2027-03', mes: '2027-03' } })], categorias: cfg.categorias, socios: [], tipos_anexo: {} }) });
    const c = (value, checked) => ({ value, checked: !!checked, focus() {} });
    el('form').elements = { descricao: c('Galpão'), valor: c('2,00'), categoria: c('aluguel'), socio: c(''), fornecedor: c(''), mm: c('01'), aa: c('2027'), vencimento: c(''), confirmado: c(''), obs: c(''), proximos: c('', true), ate_m: c('06'), ate_a: c('2027') };
    const perguntas = [], t = new Function('document', 'window', 'location', 'history', 'fetch', 'confirm', js(html) + '\nreturn { acao, salvar, mexe: () => { mexeu = true; }, ver: () => ({ mes, aberto, repetem }) };')({ getElementById: el, addEventListener() {}, querySelectorAll: () => [] }, { addEventListener() {} }, { search: '', pathname: '/g/dre-lancamentos' }, { replaceState() {} }, (u, o) => new Promise((ok, nao) => espera.push({ u, o, ok, nao })), (m) => { perguntas.push(m); return true; });
    espera[0].ok(resp('2026-12', [])); await volta();
    assert.ok(/Repetem \(2\)/.test(els.vista.textContent));
    t.acao('vista');
    assert.ok(/<b>1,00<\/b>/.test(els.lista.innerHTML) && /desde mar\/2027/.test(els.lista.innerHTML) && els.status.hidden, 'o que só começa depois aparece e não soma');
    t.acao('abrir', 'R1@2027-01'); assert.ok(/mes=2027-01$/.test(espera[1].u)); espera[1].ok(resp('2027-01', [item])); await volta();
    assert.ok(t.ver().aberto.id === 'R1@2027-01' && t.ver().aberto.daqui && /title="Marcado: o que você mudar agora vale de jan\/2027 em diante\. Desmarcado: muda só este mês\. Ele continua repetindo dos dois jeitos"><input type="checkbox" name="proximos" checked>Mudar também os próximos meses<\/label>/.test(els.lado.innerHTML) && !/>De jan\/2027 em diante</.test(els.lado.innerHTML) && !/data-acao="apagar"/.test(els.lado.innerHTML));
    t.mexe(); t.salvar();
    { const p = JSON.parse(espera[2].o.body); assert.deepStrictEqual([p.acao, p.id, p.proximos, p.ate, p.ate_lido, p.dados.centavos], ['mudar', 'R1@2027-01', true, '2027-06', null, 200]); }
    espera[2].nao(new Error('caiu')); await volta(); await volta();
    /* no último mês da série não há "próximos", e mesmo assim dá pra parar por aqui (Codex #1554) */
    item.repete = false; t.ver().aberto.id = null; t.acao('abrir', 'R1@2027-01'); assert.ok(/data-acao="parar"/.test(els.lado.innerHTML), 'o último mês também para'); item.repete = true;
    t.acao('parar'); assert.ok(/jan\/2027 em diante/.test(perguntas[perguntas.length - 1]));
    assert.deepStrictEqual(JSON.parse(espera[3].o.body), { acao: 'apagar', parar: true, id: 'R1@2027-01', rev: 0 }); }
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('ok — os lançamentos do DRE: centavos inteiros, o clique duplo não dobra, apagar deixa rastro, o que se repete não nasce duas vezes nem muda o passado, só admin');
})().catch((e) => { console.error(e); process.exit(1); });
