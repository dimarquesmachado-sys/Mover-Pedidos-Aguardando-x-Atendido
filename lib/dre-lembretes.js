'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/dre-lembretes.js — O QUE ESTÁ PEDINDO ATENÇÃO NO DRE (25/12/2026 — D10 de docs/NORTE-DRE.md). Peça PURA, só leitura

   Só o que dá pra provar com o que já está lançado; vencimento de imposto que ninguém informou não se inventa.
     vencido   previsto com vencimento antes de hoje
     semana    previsto que vence de hoje a 7 dias
     parado    previsto sem vencimento, de mês que já acabou: ou foi pago e falta confirmar, ou não existiu
     carteira  dinheiro parado na carteira da Shopee: 10 dias ou mais sem saque (lib/financas-carteira-shopee › parado; 28/12, uma loja passou meses sem sacar)
     guia      mês do Simples que acabou e não tem a DAS lançada (nem prevista)
     apurado   mês do Lucro Presumido que acabou e a contabilidade ainda não informou o imposto que vem da nota (sem ele o mês não tem lucro; de março em diante, a CBS e o IBS também)
     nota      mês com nota de venda que não bate com a regra (01/01/2027, lib/dre-notas-regra): o deste mês e o do passado, enquanto dá pra consertar
   Olha os 12 meses de trás e o que vem. Guia e apurado, só dos 3 últimos que acabaram: antes disso é história. Mês FECHADO não pede nada, menos a guia do Presumido, que
   continua podendo ser lançada e paga.

     lembretes({ hoje: 'AAAA-MM-DD', regimeDe(mes), doMes(mes) → { ok, lancamentos } | { ok:false, erro }, categorias, fechado(mes) → true/false, apurados(mes) → { id: … }, tributosDe(mes), carteira?, notas?(mes) → { problemas } | null })
       → { itens: [{ tipo, mes, nome, centavos?, vencimento?, dias?, saque?, desde?, lido? }] }   vencido e semana na ordem do vencimento; o resto, do mais antigo pro mais novo
     Uma leitura que falha estoura (quem chama responde o erro): lista curta por engano parece "está tudo em dia".
   ═══════════════════════════════════════════════════════════════════════════════ */
const { venda } = require('./dre-presumido-mes');
const ATRAS = 12, FALTA = 3, DIAS = 7;
const andar = (m, n) => { const x = +m.slice(0, 4) * 12 + +m.slice(5) - 1 + n; return Math.floor(x / 12) + '-' + String(x % 12 + 1).padStart(2, '0'); };
/* o que falta é a MESMA regra que deixa o mês sem lucro (lib/dre-presumido-mes › venda; Codex #1763). O PIS e a Cofins que só esperam o ICMS saem dele sozinhos: não se pedem */
const semApurado = (tributos, apurados) => venda({ tributos, receita: 0, apurados }).itens.filter((x) => x.centavos === null && x.no_maximo === undefined).map((x) => x.nome);

function lembretes(o) {
  const agora = o.hoje.slice(0, 7), ate = new Date(Date.parse(o.hoje + 'T00:00:00Z') + DIAS * 864e5).toISOString().slice(0, 10), cat = new Map(o.categorias.map((c) => [c.id, c])), itens = [];
  for (let i = -ATRAS; i <= 1; i++) {
    const mes = andar(agora, i), r = o.doMes(mes), fechado = o.fechado(mes), acabou = mes < agora;
    if (!r.ok) throw new Error(r.erro);
    for (const l of r.lancamentos) {
      const c = cat.get(l.categoria) || {};
      if (l.status !== 'previsto' || (fechado && c.tipo !== 'guia')) continue;
      const tipo = l.vencimento ? (l.vencimento < o.hoje ? 'vencido' : l.vencimento <= ate ? 'semana' : null) : acabou ? 'parado' : null;
      if (tipo) itens.push({ tipo, mes, nome: l.descricao || l.fornecedor || c.nome || l.categoria, centavos: l.centavos, vencimento: l.vencimento || null });
    }
    if (o.notas && !fechado && (i === 0 || i === -1)) { const n = o.notas(mes); if (n && n.problemas.length) itens.push({ tipo: 'nota', mes, nome: n.problemas[0].diz, quantas: n.problemas[0].notas }); }   /* (o mais grave; os outros estão na tela) */
    if (!acabou || fechado || i < -FALTA) continue;
    const g = o.regimeDe(mes);
    if (!g.ok) continue;   /* (sem regime naquele mês: não há o que cobrar) */
    if (g.regime === 'simples') { if (!r.lancamentos.some((l) => (cat.get(l.categoria) || {}).tipo === 'imposto')) itens.push({ tipo: 'guia', mes, nome: 'Simples Nacional (DAS)' }); continue; }
    const falta = semApurado(o.tributosDe(mes), o.apurados(mes));
    if (falta.length) itens.push({ tipo: 'apurado', mes, nome: falta.join(', ') });
  }
  if (o.carteira) itens.push({ tipo: 'carteira', mes: agora, nome: 'Shopee', centavos: o.carteira.valor, dias: o.carteira.dias, saque: o.carteira.saque, desde: o.carteira.desde, lido: o.carteira.lido });
  const ordem = { vencido: 0, semana: 1, nota: 2, carteira: 3, guia: 4, apurado: 5, parado: 6 };
  return { itens: itens.sort((a, b) => ordem[a.tipo] - ordem[b.tipo] || ((a.vencimento || a.mes) < (b.vencimento || b.mes) ? -1 : (a.vencimento || a.mes) > (b.vencimento || b.mes) ? 1 : 0)) };
}
module.exports = { lembretes };
