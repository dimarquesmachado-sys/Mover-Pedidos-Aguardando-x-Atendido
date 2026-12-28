'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/financas-guias.js — A GUIA DO SIMPLES GUARDADA NO FINANCEIRO, E A PROVA DE QUE FOI PAGA (27/12/2026 — docs/NORTE-FINANCAS.md, F5a)

   O dono: "subi os DAS, já disse q já tinha subido. Dá uma olhada, vc tem acesso, confere, senão pede coisas duplicado à toa". As guias estavam no Financeiro e o DRE seguia
   dizendo que faltavam: eram dois lugares que não conversavam. Agora a guia guardada vai sozinha pro DRE (quem lança é lib/checkout/rotas-dre-das), e quem diz que ela foi paga é
   o extrato do banco: a saída do valor EXATO dela, pra Receita, depois do fim do mês das vendas e até o prazo.

   · Sem a prova, ela entra como prevista: o papel é a cobrança, não o pagamento.
   · Na dúvida não se prova: duas guias do mesmo valor, de meses diferentes, e uma saída só, não se sabe qual foi paga.

     provar(guias, contas, donas?) → Map(numero → { dia, conta, linha: a do extrato })          guias: as de lib/dre-das › ler · contas: as de lib/financas-movimento › juntar
     criar({ pasta(), ler(conteudo) → Promise<{ ok, r } | { ok: false, motivo }>, conteudo(id) }) → { ler(docs) → Promise<{ guias: [{ id, nome, guia }], faltam }> }
          a leitura de cada PDF fica em <pasta>/guia-<sha>.json; `faltam`: os que não deu pra ler agora (o leitor estava ocupado)
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path'), { gravarAtomico } = require('./escrita-atomica');
/* a leitura melhorou (lib/dre-das): aumente, e as guias guardadas são lidas de novo. (2, em 28/12: a que não foi lida por falta de memória do servidor tinha ficado como "não é guia") */
const VERSAO = 2;
const FOLGA = 5;   /* o prazo que cai no fim de semana ou no feriado é cobrado dias depois */
const maisDias = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const praReceita = (x) => /receita federal|simples nacional/i.test(x.historico + ' ' + x.detalhe);

const cabe = (g, s) => s.dia.slice(0, 7) > g.mes && s.dia <= maisDias(g.pagar_ate, FOLGA);
const prazo = (a, b) => a.pagar_ate.localeCompare(b.pagar_ate);
/* quantas guias, no máximo, estas saídas (em ordem de dia) pagam, cada saída uma só: a de prazo menor primeiro, com a saída mais antiga que a alcança, é o que cabe mais */
function pagam(gs, ss) { const l = ss.slice(); let n = 0; for (const g of gs.slice().sort(prazo)) { const i = l.findIndex((s) => cabe(g, s)); if (i >= 0) { l.splice(i, 1); n++; } } return n; }
/* `donas`: as que já estão no DRE como pagas ({ numero, mes, pagar_ate, total }). A saída delas não prova outra: a guia tirada de novo, com o mesmo valor, somaria duas vezes (Codex #2227) */
function provar(guias, contas, donas) {
  const saidas = new Map(), grupos = new Map(), prova = new Map();
  for (const c of contas) for (const m of c.meses) for (const x of m.linhas) if (x.valor < 0 && praReceita(x)) { const l = saidas.get(-x.valor) || []; l.push({ dia: x.dia, conta: c.conta, linha: x }); saidas.set(-x.valor, l); }
  for (const l of saidas.values()) l.sort((a, b) => a.dia.localeCompare(b.dia));
  for (const g of (donas || []).slice().sort(prazo)) { const l = saidas.get(g.total) || [], i = l.findIndex((s) => cabe(g, s)); if (i >= 0) prova.set(g.numero, l.splice(i, 1)[0]); }
  for (const g of new Map(guias.map((k) => [k.numero, k])).values()) if (!prova.has(g.numero) && (saidas.get(g.total) || []).some((s) => cabe(g, s))) { const l = grupos.get(g.total) || []; l.push(g); grupos.set(g.total, l); }
  for (const [total, gs] of grupos) {
    /* a guia está provada quando, de qualquer jeito que as saídas se distribuam, ela foi paga: sem ela, sobra saída. As do mesmo mês valem uma pela outra, e fica a de prazo menor.
       Contar guias e saídas não basta: a saída de dezembro não diz se a de outubro pagou julho ou agosto (Codex #2227) */
    const ss = saidas.get(total); const certas = []; gs.sort(prazo);
    for (const mes of new Set(gs.map((g) => g.mes))) {
      let quantas = pagam(gs, ss) - pagam(gs.filter((g) => g.mes !== mes), ss);
      for (const g of gs) if (g.mes === mes && quantas && pagam(certas.concat(g), ss) > certas.length) { certas.push(g); quantas--; }
    }
    /* o dia de cada uma: a de prazo menor fica com a saída mais antiga que ainda não tire a de nenhuma outra */
    let sobra = ss, faltam = gs; certas.sort(prazo);
    for (const g of certas) {
      const outras = faltam.filter((k) => k !== g), s = sobra.find((x) => cabe(g, x) && pagam(outras, sobra.filter((y) => y !== x)) === pagam(faltam, sobra) - 1);
      if (s) prova.set(g.numero, s); sobra = sobra.filter((y) => y !== s); faltam = outras;
    }
  }
  return prova;
}

const seLe = (d) => d.tipo === 'guia' && d.ext === 'pdf' && !d.tirado && !d.outra;
function criar({ pasta, ler, conteudo }) {
  const onde = (d) => path.join(pasta(), 'guia-' + String(d.sha).replace(/[^0-9a-f]/gi, '').slice(0, 32) + '.json'), semDisco = new Map();
  const guardado = (d) => { try { const x = JSON.parse(fs.readFileSync(onde(d), 'utf8')); return x && x.v === VERSAO && Array.isArray(x.guias) ? x.guias : semDisco.get(d.sha); } catch (e) { return semDisco.get(d.sha); } };
  return { async ler(docs) {
    const guias = []; let faltam = 0;
    for (const d of docs.filter(seLe)) {
      let g = guardado(d);
      if (!g) {
        const c = conteudo(d.id); if (!c.ok) { faltam++; continue; }
        const l = await ler(c.buf); if (!l.ok && l.motivo === 'ocupado') { faltam++; continue; }
        /* o que não é a guia da Receita (o extrato do Simples, o DARE), ou não abre, fica sem guia nenhuma: não se tenta de novo */
        g = l.ok && l.r.ok ? l.r.guias : [];
        try { gravarAtomico(onde(d), JSON.stringify({ v: VERSAO, guias: g })); } catch (e) { semDisco.set(d.sha, g); }
      }
      for (const guia of g) guias.push({ id: d.id, nome: d.nome, guia });
    }
    return { guias, faltam };
  } };
}
module.exports = { VERSAO, provar, criar, seLe };
