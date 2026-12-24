'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/dre-presumido.js — A CONTA DO IRPJ E DA CSLL NO LUCRO PRESUMIDO (23/12/2026 — P1 de docs/NORTE-DRE.md)

   O dono: "Quero abrir a DRE de janeiro com os tributos, percentuais, faixas, datas e fórmulas já configurados". Peça PURA: recebe a receita
   fiscal (centavos) e as REGRAS com vigência; devolve a conta, parcela por parcela. Não lê venda, não grava, não sabe de empresa.

   A CONTA DO TRIMESTRE
     limite disponível = R$ 1.250.000 + a sobra dos trimestres anteriores DO MESMO ANO · normal = até o limite · excedente = o que passa
     base = normal × presunção + excedente × presunção × (1 + acréscimo) + adições
     IRPJ = 15% da base + 10% do que a BASE passa de R$ 20.000 por mês · CSLL = 9% da base (sem adicional)
   O adicional olha a BASE, nunca o faturamento: "R$ 750 mil no trimestre" só vale pra comércio puro sem outra receita.

   A CSLL DO 1º TRIMESTRE DE 2027 tem dois acréscimos (10% até fevereiro, 20% de março em diante) e a norma ainda não disse como dividir o
   excedente. Com excedente ali, a conta sai pela MENOR taxa (a parte que ninguém discute) e `em_revisao` diz quanto a mais daria pela maior.
   Sem excedente não há o que dividir, nem pendência.

   O 4º TRIMESTRE acerta o ano (IN RFB 2.305/2025, art. 15, § 5º): o excedente do ano é o que passou de R$ 5 milhões. Se é maior que a soma do
   que já foi majorado, o 4º leva só a diferença; se é menor (ou zero), o 4º não leva nada e os trimestres de trás são refeitos com a parte
   deles — a diferença a favor sai em `ajustes`, nunca some dentro do 4º: usar é decisão com a contabilidade.

   A PROVISÃO DO MÊS é gerencial (a apuração é por trimestre): o acumulado estimado até o mês − o que já foi reconhecido no trimestre. O
   limite do adicional cresce R$ 20.000 por mês decorrido; o da presunção maior é o do trimestre INTEIRO (não se divide por três). Pode dar
   negativo (o mês devolve o que o anterior provisionou a mais), e no 3º mês a soma é a conta do trimestre.

   Conferido em 23/12/2026: LC 224/2025 art. 4º §§ 4º e 5º, com a redação da LC 239/2026 (acréscimo de 10% → 20%; IRPJ em 01/01/2027, CSLL
   em 01/03/2027); IN RFB 2.305/2025 arts. 14 e 15 (IN 2.306/2026). As contas são em inteiros: centavos e milionésimos (15% = 150000).

   O PERCENTUAL MORA AQUI (antes a regra do norte era deixar em branco; o dono, 23/12: "Este pedido substitui a orientação anterior"): é o ponto
   de partida, com a vigência, e quem chama pode mandar outro (a configuração da empresa, no P2).

   regra = { presuncao, aliquota, adicional, acrescimos: [{ de: 'AAAA-MM', valor }] } — tudo em milionésimos (REGRAS: o ponto de partida)
   ano({ ano, trimestres: [{ receita, adicoes?, meses? } | null], regras?, limites? }) → { trimestres: [...], ajustes, excedente_do_ano }
   provisao({ ano, trimestre, meses: [c1, c2?, c3?], adicoes?: [{ irpj, csll } de cada mês], sobra?, regras?, limites? }) → { meses: [{ irpj, csll, acumulado }], excedente }
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const MIL = 1000000n;
const REGRAS = Object.freeze({
  irpj: Object.freeze({ presuncao: 80000, aliquota: 150000, adicional: 100000, acrescimos: Object.freeze([Object.freeze({ de: '2026-01', valor: 100000 }), Object.freeze({ de: '2027-01', valor: 200000 })]) }),
  csll: Object.freeze({ presuncao: 120000, aliquota: 90000, adicional: 0, acrescimos: Object.freeze([Object.freeze({ de: '2026-04', valor: 100000 }), Object.freeze({ de: '2027-03', valor: 200000 })]) }),
});
/* centavos: a quota do trimestre, o limite do ano e o que a base pode ter por mês sem adicional */
const LIMITES = Object.freeze({ trimestre: 125000000, ano: 500000000, adicional_mes: 2000000 });

const inteiro = (v, nome, negativo) => { if (!Number.isSafeInteger(v) || (!negativo && v < 0)) throw new Error('dre-presumido: ' + nome + ' tem que ser em centavos inteiros'); return v; };
/* n ÷ d, arredondado pro centavo mais perto (o meio, pra longe do zero) */
function dividir(n, d) { const neg = n < 0n, a = neg ? -n : n, q = (a * 2n + d) / (d * 2n); return Number(neg ? -q : q); }
const parte = (centavos, taxa) => dividir(BigInt(centavos) * BigInt(taxa), MIL);
const mesesDo = (ano, t) => [1, 2, 3].map((k) => ano + '-' + String((t - 1) * 3 + k).padStart(2, '0'));

/* o acréscimo da presunção no trimestre: um só, ou dois quando ele muda no meio (`menor` vale; `maior` é o que está em dúvida) */
function acrescimoDo(regra, ano, t) {
  const v = mesesDo(ano, t).map((m) => { const r = regra.acrescimos.filter((x) => x.de <= m).pop(); return r ? r.valor : 0; });
  return { menor: Math.min(...v), maior: Math.max(...v) };
}
/* a base em décimos de milionésimo de centavo — só vira centavo no fim, pra não somar arredondamento */
function calcular(regra, normal, excedente, adicoes, acrescimo, limiteAdicional) {
  const cheia = (BigInt(normal) * MIL + BigInt(excedente) * (MIL + BigInt(acrescimo))) * BigInt(regra.presuncao) + BigInt(adicoes) * MIL * MIL;   /* ÷ 10^12 = centavos */
  const D = MIL * MIL, sobra = cheia - BigInt(limiteAdicional) * D, adic = regra.adicional && sobra > 0n ? dividir(sobra * BigInt(regra.adicional), D * MIL) : 0;
  const total = dividir(cheia * BigInt(regra.aliquota) + (regra.adicional && sobra > 0n ? sobra * BigInt(regra.adicional) : 0n), D * MIL);
  return { presuncao_normal: regra.presuncao, presuncao_excedente: parte(regra.presuncao, 1000000 + acrescimo), base: dividir(cheia, D), aliquota: regra.aliquota, normal: total - adic, adicional: adic, total };
}
function doTrimestre(o, regras, ano, t, normal, excedente) {
  const meses = o.meses === undefined ? 3 : o.meses, ad = o.adicoes || {}, r = {};
  for (const k of ['irpj', 'csll']) {
    const ac = acrescimoDo(regras[k], ano, t), faz = (a) => calcular(regras[k], normal, excedente, inteiro(ad[k] || 0, 'adição', true), a, o.adicionalMes * meses);
    r[k] = faz(ac.menor);
    r[k].em_revisao = excedente > 0 && ac.maior !== ac.menor ? faz(ac.maior).total - r[k].total : 0;
  }
  return r;
}

function ano(o) {
  const regras = o.regras || REGRAS, lim = o.limites || LIMITES;
  if (!Number.isInteger(o.ano) || !Array.isArray(o.trimestres) || !o.trimestres.length || o.trimestres.length > 4) throw new Error('dre-presumido: falta o ano ou os trimestres');
  const saida = []; let sobra = 0, acumulada = 0, majorado = 0, inteiros = true;
  o.trimestres.forEach((q, i) => {
    const t = i + 1;
    /* trimestre sem a receita: não há sobra que se conheça dali pra frente, nem ano pra acertar */
    if (!q || q.receita === null || q.receita === undefined) { inteiros = false; sobra = 0; saida.push(null); return; }
    const receita = inteiro(q.receita, 'receita'), x = { adicoes: q.adicoes, meses: q.meses, adicionalMes: lim.adicional_mes };
    acumulada += receita;
    const disponivel = lim.trimestre + sobra;
    const excedente = Math.max(0, receita - disponivel); let acerto = null;
    if (t === 4 && inteiros) {
      const doAno = Math.max(0, acumulada - lim.ano);
      /* (o excedente do 4º já sai certo daqui de cima: com a quota de ¼ do ano, "receita − limite com a sobra" é sempre "o excedente do ano −
         o já majorado", ou zero — o teste confere em milhares de anos. O que falta é o caso de já se ter majorado DEMAIS) */
      acerto = { excedente_do_ano: doAno, ja_majorado: majorado };
    }
    const r = { trimestre: t, receita, sobra_anterior: sobra, limite: disponivel, normal: receita - excedente, excedente, limite_confirmado: inteiros, ...doTrimestre(x, regras, o.ano, t, receita - excedente, excedente) };
    if (acerto) r.acerto = acerto;
    sobra = Math.max(0, disponivel - receita); majorado += excedente;
    r.sobra_seguinte = t < 4 ? sobra : 0;
    saida.push(r);
  });
  /* o ano majorou menos do que os trimestres já tinham majorado: refaz cada um com a parte dele */
  const ajustes = [], q4 = saida[3];
  if (q4 && q4.acerto && q4.acerto.excedente_do_ano < q4.acerto.ja_majorado) {
    const { excedente_do_ano: doAno, ja_majorado: ja } = q4.acerto; let dado = 0; const quem = saida.slice(0, 3).filter((x) => x.excedente > 0);
    quem.forEach((x, n) => {
      const novo = n === quem.length - 1 ? doAno - dado : Number(BigInt(x.excedente) * BigInt(doAno) / BigInt(ja)); dado += novo;
      const q = o.trimestres[x.trimestre - 1], r = doTrimestre({ adicoes: q.adicoes, meses: q.meses, adicionalMes: lim.adicional_mes }, regras, o.ano, x.trimestre, x.receita - novo, novo);
      ajustes.push({ trimestre: x.trimestre, excedente_antes: x.excedente, excedente_novo: novo, irpj: r.irpj.total - x.irpj.total, csll: r.csll.total - x.csll.total });
    });
  }
  return { ano: o.ano, trimestres: saida, ajustes, excedente_do_ano: inteiros && saida.length === 4 ? q4.acerto.excedente_do_ano : null };
}

function provisao(o) {
  const regras = o.regras || REGRAS, lim = o.limites || LIMITES, t = o.trimestre;
  if (!Number.isInteger(o.ano) || ![1, 2, 3, 4].includes(t) || !Array.isArray(o.meses) || !o.meses.length || o.meses.length > 3) throw new Error('dre-presumido: provisão de qual trimestre?');
  const limite = lim.trimestre + inteiro(o.sobra || 0, 'sobra'), meses = [], adicoes = { irpj: 0, csll: 0 }; let receita = 0, ir = 0, cs = 0, excedente = 0;
  o.meses.forEach((m, i) => {
    receita += inteiro(m, 'receita', true);   /* um mês só de devolução pode ser negativo; o acumulado, abaixo de zero, não tem imposto */
    const rec = Math.max(0, receita); excedente = Math.max(0, rec - limite);
    /* a adição também acumula: a do 1º mês continua na base do trimestre (Codex #1632) */
    for (const k of ['irpj', 'csll']) adicoes[k] += inteiro((o.adicoes && o.adicoes[i] && o.adicoes[i][k]) || 0, 'adição', true);
    const r = doTrimestre({ adicoes, meses: i + 1, adicionalMes: lim.adicional_mes }, regras, o.ano, t, rec - excedente, excedente);
    meses.push({ irpj: r.irpj.total - ir, csll: r.csll.total - cs, acumulado: { receita, irpj: r.irpj, csll: r.csll } });
    ir = r.irpj.total; cs = r.csll.total;
  });
  return { limite, excedente, meses };
}

module.exports = { ano, provisao, REGRAS, LIMITES };
