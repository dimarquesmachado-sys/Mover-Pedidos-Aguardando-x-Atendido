'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/dre-ipi-das-vendas.js — O IPI DE CADA VENDA, PELA NOTA DELA (02/01/2027)

   O dono, com as regras de IPI da contabilidade: "tb comunicar o motor do dashboard pra essas regras e calcular direito". O IPI muda de produto pra produto
   (NCM, origem, exceção dentro do mesmo NCM), o kit sai na nota aberto nos produtos dele, e a tabela muda em março: quem sabe o de cada venda é a nota.
   As notas de todos os canais entram sozinhas no DRE toda noite (lib/dre-notas-bling), e cada uma diz o número do pedido do Bling (lib/dre-xml › pedido_bling).

     abrir(dir) → doPedido(pedido, dia) → { ipi, nota, uf } (centavos; a soma das notas dele) | null: a nota não está aqui, ou não se sabe — nunca zero no lugar
       dia: o da venda (AAAA-MM-DD). A nota é procurada no mês dele e no seguinte. Quem soma um período inteiro abre uma vez só: cada mês é lido uma vez
     dosDias(dir, de, ate) → [{ pedido, ipi, nota, uf, dia }] das notas emitidas nesses dias (`ipi` 0: a nota diz que não tem; serve pelo estado)
     selo(dir, de, ate) → muda quando entra, sai ou é cancelada uma nota nesses meses
   Vale a nota autorizada, de saída, normal e de VENDA. Cancelada, devolução, remessa e complementar não entram.
   ═══════════════════════════════════════════════════════════════════════════════ */
const N = require('./dre-notas');

const seguinte = (m) => (m.slice(5) === '12' ? (+m.slice(0, 4) + 1) + '-01' : m.slice(0, 5) + String(+m.slice(5) + 1).padStart(2, '0'));
const _lidos = new Map();
/* o mês → Map(pedido → { ipi, nota, uf, dia }); null = não consegui ler */
function doMes(dir, mes) {
  const k = dir + '|' + mes, s = N.seloDoMes(dir, mes), ja = _lidos.get(k); if (ja && ja.s === s) return ja.m;
  const m = new Map();
  const r = N.doMes(dir, mes, (d) => {
    if (!d.pedido_bling || d.papel !== 'emitida' || d.sentido !== 'saida' || d.finalidade !== 'normal' || !d.itens.some((i) => N.grupoDoItem(d, i.cfop) === 'vendas')) return;
    const t = d.totais, a = m.get(d.pedido_bling) || { ipi: 0, nota: 0, uf: (d.destinatario && d.destinatario.uf) || null, dia: d.dia };
    a.nota += t.nota; a.ipi = a.ipi === null || typeof t.ipi !== 'number' ? null : a.ipi + t.ipi; m.set(d.pedido_bling, a);
  });
  const v = r.erro ? null : m; if (r.erro) console.warn('[DRE] o IPI das vendas de ' + mes + ' não saiu: ' + r.erro);
  if (_lidos.size > 40) _lidos.clear(); _lidos.set(k, { s, m: v }); return v;
}
const serve = (x) => x.ipi !== null && x.nota > x.ipi;   /* (nota sem o total do IPI, ou com mais IPI que nota: não se sabe) */

function abrir(dir) {
  const meses = new Map(), mesDe = (m) => { if (!meses.has(m)) meses.set(m, doMes(dir, m)); return meses.get(m); };
  return (pedido, dia) => {
    const p = String(pedido == null ? '' : pedido).trim(); if (!/^\d{1,15}$/.test(p)) return null;
    const mes = String(dia || '').slice(0, 7); if (!N.ehMes(mes)) return null;
    const l = [mes, seguinte(mes)].map(mesDe); if (l.includes(null)) return null;
    const x = l.map((m) => m.get(p)).filter(Boolean); if (!x.length || !x.every(serve)) return null;
    return { ipi: x.reduce((a, y) => a + y.ipi, 0), nota: x.reduce((a, y) => a + y.nota, 0), uf: x[0].uf };
  };
}
function dosDias(dir, de, ate) {
  const l = []; for (let m = de.slice(0, 7); m <= ate.slice(0, 7); m = seguinte(m)) for (const [pedido, x] of doMes(dir, m) || []) if (x.dia >= de && x.dia <= ate && serve(x)) l.push(Object.assign({ pedido }, x));
  return l;
}
function selo(dir, de, ate) { const l = []; for (let m = de; m <= ate; m = seguinte(m)) l.push(N.seloDoMes(dir, m)); return l.join('/'); }

module.exports = { abrir, dosDias, selo };
