'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/dre-conta-imposto.js — A CONTA-CORRENTE DE CADA IMPOSTO: DÉBITO, CRÉDITO, GUIA PAGA E SALDO (24/12/2026 — P4b de docs/NORTE-DRE-PRESUMIDO.md)

   O dono: "no começo, ainda vao ter creditos, entao precisará tb algum campo pra gente subir o valor disso. Ou quando chega uma importação nF de
   compra, pra conseguir deixar registrado, ja que é debito e crédito o sistema. … tem também o DIFAL ICMS q a gente recolherá via GNRE".

   CRÉDITO E GUIA SÃO LANÇAMENTOS (lib/dre-lancamentos: anexo, previsto/confirmado, histórico), em categorias FIXAS que moram aqui, não na
   configuração da empresa: a tela só as oferece a quem tem mês no Lucro Presumido. Crédito previsto = a conferir (não abate); confirmado = a
   contabilidade validou. Uma guia por lançamento; a de juros e multa vai à parte, como despesa do mês em que foi paga.

   A CONTA DO MÊS: débito − crédito do mês − saldo credor que veio de trás = a recolher; o que sobra passa pro mês seguinte. Só ICMS próprio, IPI, CBS e
   IBS têm crédito, e cada um só abate o seu: o crédito de ICMS de São Paulo não paga DIFAL, FCP nem ST de outro estado, e CBS não paga IBS.
   O "a recolher" que a contabilidade informou manda no calculado, e a diferença é dita. A guia paga dá baixa: nunca é despesa.
   Mês de trás com crédito e sem o débito informado: o saldo não se sabe (null com o motivo), nunca zero.
   O DIFAL que o Mercado Livre já cobrou é pagamento do DIFAL.
   (29/12) O IR que o banco reteve na aplicação abate o IRPJ do trimestre (`retido`), menos quando a contabilidade já disse o "a recolher": o número dela vem depois das retenções.

   NO DRE: o crédito de frete e serviço soma no resultado (a despesa está lá pelo valor cheio). O de compra, importação e estoque NÃO soma: ele barateia a
   mercadoria, e se o custo do Bling já está sem o imposto contaria duas vezes. Aparece fora da soma.

   comFiscais(config, valeEm?) → a configuração com as categorias fixas; valeEm(tributo, mes) → null | por que não vale
   desdeQuando(regimes, mes)            → 'AAAA-MM' | null: o começo do período seguido no Presumido
   pagos(mes, lancamentos)              → { id: { pago, a_pagar_previsto } }
   conta({ mes, desde, modoDe(tributo, m), apuradosDe(competencia), lancamentos, venda, lucro, difalML (null: a fatura não veio) }) → { id: { … } }
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const { cadastro } = require('./dre-tributos');
const { competenciaDe } = require('./dre-apurados');

const NOMES = new Map(cadastro().map((t) => [t.id, t.nome]));
const COM_CREDITO = Object.freeze(['icms', 'ipi', 'cbs', 'ibs']);
const DO_LUCRO = ['irpj', 'csll'];
/* [id, nome, tipo, tributo, soma no resultado?] — o prefixo "fiscal:" não existe em categoria criada pela empresa */
const CREDITOS = [['icms-estoque', 'Crédito de ICMS: estoque de abertura', 'icms'], ['icms-compra', 'Crédito de ICMS: compra e importação', 'icms'], ['icms-frete', 'Crédito de ICMS: frete (CT-e)', 'icms', true],
  ['ipi-compra', 'Crédito de IPI: compra e importação', 'ipi'], ['cbs-estoque', 'Crédito de CBS: estoque de abertura', 'cbs'], ['cbs-compra', 'Crédito de CBS: compra e importação', 'cbs'],
  ['cbs-servico', 'Crédito de CBS: frete, publicidade, comissão e serviços', 'cbs', true], ['ibs-compra', 'Crédito de IBS: compra e importação', 'ibs'], ['ibs-servico', 'Crédito de IBS: frete, publicidade, comissão e serviços', 'ibs', true]];
const GUIAS = ['icms', 'difal', 'fcp', 'icms-st', 'ipi', 'pis', 'cofins', 'cbs', 'ibs', 'seletivo', 'irpj', 'csll'];
const FISCAIS = Object.freeze(GUIAS.map((t) => ({ id: 'fiscal:guia-' + t, nome: 'Guia de ' + NOMES.get(t) + (t === 'difal' ? ' (GNRE)' : ''), tipo: 'guia', tributo: t, soma: false }))
  .concat(CREDITOS.map(([id, nome, tributo, soma]) => ({ id: 'fiscal:credito-' + id, nome, tipo: 'credito', tributo, soma: !!soma }))));
const DA = new Map(FISCAIS.map((c) => [c.id, c]));

const comFiscais = (config, valeEm) => Object.assign({}, config, { categorias: config.categorias.concat(FISCAIS.map((c) => Object.assign({ contabil: '', ativa: true }, c, valeEm ? { recusa: (mes) => valeEm(c.tributo, mes) } : {}))) });

const mesSeguinte = (m) => (m.slice(5) === '12' ? (+m.slice(0, 4) + 1) + '-01' : m.slice(0, 5) + String(+m.slice(5) + 1).padStart(2, '0'));
const mesBR = (m) => m.slice(5) + '/' + m.slice(0, 4);
/* o 1º mês do Lucro Presumido SEM INTERRUPÇÃO até `mes` (duas linhas seguidas do mesmo regime são o mesmo período): é de lá que o saldo anda (Codex #1661) */
function desdeQuando(regimes, mes) {
  let de = null;
  for (const r of regimes.filter((x) => x.de <= mes).reverse()) { if (r.regime !== 'presumido') break; de = r.de; }
  return de;
}
const PARADO = ['fora', 'zero', 'se', 'teste'];

function conta(o) {
  const desligado = (id, m) => ['fora', 'teste'].includes(o.modoDe(id, m)), vale = (c, m) => c.tipo !== 'credito' || !desligado(c.tributo, m);   /* o crédito de imposto desligado depois não abate */
  const soma = (tipo, tributo, status, neste) => o.lancamentos.reduce((s, l) => { const c = DA.get(l.categoria); return c && c.tipo === tipo && c.tributo === tributo && l.status === status && neste(l.mes) && vale(c, l.mes) ? s + l.centavos : s; }, 0);
  const daVenda = new Map((o.venda ? o.venda.itens : []).map((x) => [x.id, x])), fora = {};
  for (const id of GUIAS) {
    const lucro = DO_LUCRO.includes(id), comp = competenciaDe(id, o.mes), neste = (m) => competenciaDe(id, m) === comp;
    const ap = (!desligado(id, o.mes) && o.apuradosDe(comp)[id]) || null, r =   /* (o apurado de imposto desligado depois não vale: nem o débito nem o “a recolher” — Codex #1661) */
      { tem_credito: COM_CREDITO.includes(id), debito: null, credito: 0, credito_a_conferir: 0, saldo_anterior: 0, saldo_seguinte: 0, calculado: null, a_recolher: null, informado: false, pago: 0, pago_ml: 0, retido: 0, a_pagar_previsto: 0, falta: null, motivo: null };
    r.pago = soma('guia', id, 'confirmado', neste); r.a_pagar_previsto = soma('guia', id, 'previsto', neste);
    if (lucro) { const l = o.lucro && o.lucro.ok && o.lucro.estado === 'trimestre' ? o.lucro[id] : null; r.debito = !l ? null : l.apurado ? l.apurado.debito : l.conta.total; if (!l) r.motivo = o.lucro && !o.lucro.ok ? o.lucro.motivo : 'o trimestre ainda não fechou'; }
    else { const x = daVenda.get(id); r.debito = x ? x.centavos : PARADO.includes(o.modoDe(id, o.mes)) ? 0 : null; if (r.debito === null) r.motivo = 'falta o imposto das vendas'; }
    if (r.tem_credito) {
      r.credito = soma('credito', id, 'confirmado', neste); r.credito_a_conferir = soma('credito', id, 'previsto', neste);
      /* o saldo vem andando desde o 1º mês do regime. Sem crédito nenhum até ali, ele é zero e o débito não importa */
      let saldo = 0, falta = null;
      for (let m = o.desde; m < o.mes; m = mesSeguinte(m)) {
        const tenho = saldo + soma('credito', id, 'confirmado', (x) => x === m); if (!tenho) continue;
        const a = o.apuradosDe(m)[id], d = a && !desligado(id, m) ? a.debito : PARADO.includes(o.modoDe(id, m)) ? 0 : null;
        if (d === null) { falta = m; break; }
        saldo = Math.max(0, tenho - d);
      }
      r.saldo_anterior = falta ? null : saldo;
      if (falta) r.motivo = 'o saldo que vem de trás não fecha: informe o ' + NOMES.get(id) + ' das vendas de ' + mesBR(falta);
    }
    if (r.debito !== null && r.saldo_anterior !== null) { const x = r.debito - r.credito - r.saldo_anterior; r.calculado = Math.max(0, x); r.saldo_seguinte = Math.max(0, -x); } else r.saldo_seguinte = null;
    r.a_recolher = r.calculado;
    if (ap && ap.recolher !== null && r.debito !== null) { r.a_recolher = ap.recolher; r.informado = true; }
    /* a fatura do ML que não veio (ou veio pela metade) não é "ele não recolheu nada": o que falta pagar não se sabe (Codex #1661) */
    if (id === 'difal' && ap) { r.pago_ml = o.difalML; if (o.difalML === null) r.motivo = 'a fatura do Mercado Livre não veio completa: não sei quanto de DIFAL ele já recolheu'; }
    if (id === 'irpj' && r.debito !== null && !r.informado && !desligado(id, o.mes)) r.retido = (o.lucro.aplicacao || {}).retido || 0;
    if (r.a_recolher !== null && r.pago_ml !== null) r.falta = r.a_recolher - r.pago - r.pago_ml - r.retido;
    fora[id] = r;
  }
  return fora;
}

/* só o que se pagou de cada imposto (as mesmas somas da `conta`), sem depender das vendas nem da fatura: é o que o mês fechado atualiza (Codex #1749) */
function pagos(mes, lancamentos) {
  const r = {}; for (const id of GUIAS) r[id] = { pago: 0, a_pagar_previsto: 0 };
  for (const l of lancamentos) { const c = DA.get(l.categoria); if (c && c.tipo === 'guia' && competenciaDe(c.tributo, l.mes) === competenciaDe(c.tributo, mes)) r[c.tributo][l.status === 'confirmado' ? 'pago' : 'a_pagar_previsto'] += l.centavos; }
  return r;
}
module.exports = { pagos, comFiscais, desdeQuando, conta, FISCAIS, COM_CREDITO };
