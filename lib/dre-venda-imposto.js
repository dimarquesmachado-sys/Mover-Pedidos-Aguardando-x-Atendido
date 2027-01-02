'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/dre-venda-imposto.js — O IMPOSTO DE UMA VENDA, POR ESTADO, EM CADA PERÍODO DO LUCRO PRESUMIDO (25/12/2026 — P6b de docs/NORTE-DRE-PRESUMIDO.md). Peça PURA

   O pedido do dono: 'Criar "Comparar janeiro/fevereiro com março"' … 'Não alterar anúncios ou emitir documentos'. Aqui é uma venda só, ao preço que se
   digita; a cesta de vendas de verdade é o P8. É SIMULAÇÃO: não entra no DRE — lá quem manda é o apurado da contabilidade.

   A venda é de SP pra consumidor final, com o preço FECHADO (o que o cliente paga já tem todos os impostos dentro):
     ICMS     no próprio estado, a alíquota de SP; pra outro, 4% (importado) ou 12% / 7%       DIFAL   a interna do destino menos essa
     FCP      só o geral do estado (lib/dre-uf)                                               IPI     por fora do produto, dentro do preço; só se informado
     PIS e Cofins   sobre o preço sem IPI, ICMS e DIFAL                                       CBS e IBS   por fora: (preço − IPI − ICMS − DIFAL − FCP) ÷ (1 + a soma das duas)
   Conferido com os exemplos T1 a T3 do pedido. FORA da conta (a tela diz): crédito da compra, custo, tarifa, frete, IRPJ e CSLL, ST e produto com regra própria.

     calcular({ preco, uf, importado, ipi, tributos, interna, fcp }) → { ok:true, itens: [{ id, nome, centavos }], total, sobra } | { ok:false, motivo }
       preco em centavos · ipi, interna e fcp em % · tributos: lib/dre-tributos › doMes
     comparar({ preco, importado, ipi, periodos, estados }) → [{ uf, periodos: [o calcular de cada um + interna, era?] }]
       periodos: [{ de, ate, tributos }] (lib/dre-tributos › doAno) · estados(uf, dia): lib/dre-uf › em
       Dentro do período vale a alíquota do ÚLTIMO dia dele; se o estado mudou no meio, `era` diz { ate, interna, fcp }
   ═══════════════════════════════════════════════════════════════════════════════ */
const { UFS } = require('./dre-ie');
const SAI_12 = Object.freeze(['MG', 'PR', 'RJ', 'RS', 'SC']);
const PARADO = Object.freeze(['fora', 'zero', 'se', 'teste']);
const cent = (x) => Math.round(+x.toFixed(6));

function calcular(o) {
  const t = o.tributos, itens = [], nao = (motivo) => ({ ok: false, motivo }), conta = (id) => !PARADO.includes(t[id].modo);
  const falta = ['icms', 'pis', 'cofins', 'cbs', 'ibs'].filter((id) => conta(id) && Object.values(t[id].campos).some((v) => v === null || v === undefined)).map((id) => t[id].nome);
  if (falta.length) return nao('falta o percentual: ' + falta.join(', '));
  const poe = (id, v) => { if (conta(id)) itens.push({ id, nome: id === 'difal' ? 'DIFAL' : t[id].nome, centavos: v }); return conta(id) ? v : 0; };
  const c = t.icms.campos, sp = o.uf === 'SP', origem = !conta('icms') ? 0 : sp ? c.interna : o.importado ? c.importado : SAI_12.includes(o.uf) ? c.uf12 : c.uf7;
  if (!sp && o.interna < origem) return nao('a alíquota de ' + o.uf + ' (' + String(o.interna).replace('.', ',') + '%) é menor que a da saída de SP: confira na Configuração');
  const icms = poe('icms', cent(o.preco * origem / 100)), difal = sp ? 0 : poe('difal', cent(o.preco * (o.interna - origem) / 100)), fcp = sp ? 0 : poe('fcp', cent(o.preco * o.fcp / 100));
  const ipi = o.ipi ? poe('ipi', cent(o.preco - o.preco / (1 + o.ipi / 100))) : 0;
  const sem = o.preco - ipi - icms - difal, pct = (id) => (!conta(id) ? 0 : id === 'ibs' ? t.ibs.campos.estadual + t.ibs.campos.municipal : t[id].campos.percentual), base = (sem - fcp) / (1 + (pct('cbs') + pct('ibs')) / 100);
  const cbs = poe('cbs', cent(base * pct('cbs') / 100)), ibs = poe('ibs', conta('ibs') ? cent(base * t.ibs.campos.estadual / 100) + cent(base * t.ibs.campos.municipal / 100) : 0);
  for (const id of ['pis', 'cofins']) poe(id, cent((sem - cbs - ibs) * pct(id) / 100));
  const total = itens.reduce((s, x) => s + x.centavos, 0);
  return { ok: true, itens, total, sobra: o.preco - total };
}
const fimDoMes = (m) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).toISOString().slice(0, 10);
const vespera = (d) => new Date(Date.parse(d + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10);
function comparar(o) {
  return UFS.map((uf) => ({ uf, periodos: o.periodos.map((p) => {
    const fim = fimDoMes(p.ate), e = o.estados(uf, fim), no = o.estados(uf, p.de + '-01');
    const r = calcular({ preco: o.preco, uf, importado: o.importado, ipi: o.ipi, tributos: p.tributos, interna: e.interna, fcp: e.fcp });
    return Object.assign(r, uf === 'SP' ? {} : { interna: e.interna }, uf !== 'SP' && no.muda && no.muda.de <= fim ? { era: { ate: vespera(no.muda.de), interna: no.interna, fcp: no.fcp } } : {});
  }) }));
}
module.exports = { PARADO, calcular, comparar };
