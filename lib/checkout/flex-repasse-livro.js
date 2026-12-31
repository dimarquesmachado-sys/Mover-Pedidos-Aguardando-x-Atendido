'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/checkout/flex-repasse-livro.js — O LIVRO DO REPASSE DO FLEX (25/12/2026; auditoria do Codex de 25/12, item 18). As três empresas.

   O frete gravado no histórico de uma venda Flex do ML é uma conta só (motoboy − repasse). Aqui fica cada parte, separada: o `motoboy`
   bruto, o `repasse` que o ML creditou, o `estorno` do repasse e o `frete` líquido que entrou na margem — e se aquilo já é definitivo:
     final        os relatórios cobrem, por inteiro e sem buraco, até 60 dias depois da venda, e o valor se sabe
     provisorio   o valor é o de agora; ainda pode mudar (o extrato ainda não disse. `do_comprador`: vale o frete que o comprador pagou; `do_ml`: o que o ML diz no custo do envio)
     a_gravar     (marca) o histórico ia mudar com este valor e ninguém confirmou que mudou: a madrugada confere a venda, mesmo a definitiva
     sem_dado     não se sabe o repasse (frete grátis ainda não liberado, relatório que faltou, valor ilegível): o motoboy ficou inteiro

   Quem confere e corrige toda madrugada é lib/checkout/flex-historico-acerto: ele relê as que não são definitivas e muda a linha no lugar. (Até
   26/12 a conferência morava aqui e mandava o Bling refazer o DIA inteiro, 3 por noite: dezembro ficou sem um repasse sequer na AMBTotal.)

   Um arquivo por mês da venda: <CACHE>/_flex_repasse/AAAA-MM.json = { dias: { dia: { lido } }, vendas: { venda: { dia, motoboy, repasse, estorno, frete,
   estado, do_comprador?, do_ml?, a_gravar?, loja? (o carrinho, na venda direta do ML) } } } — reais; sem dado de comprador. É derivado: mês ilegível vira "ninguém conferiu ainda", e é refeito.
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const PASTA = '_flex_repasse';
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const mais = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const ehObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

const arquivo = (dir, mes) => path.join(dir, PASTA, mes + '.json');
function lerMes(dir, mes) {
  try { const j = JSON.parse(fs.readFileSync(arquivo(dir, mes), 'utf8')); if (ehObj(j) && ehObj(j.dias) && ehObj(j.vendas)) return j; } catch (e) { /* não existe ou ilegível: refeito */ }
  return { dias: {}, vendas: {} };
}
function gravarMes(dir, mes, j) {
  const arq = arquivo(dir, mes), tmp = arq + '.tmp';
  fs.mkdirSync(path.dirname(arq), { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify(j)); fs.renameSync(tmp, arq);
}
function mesesEntre(de, ate) { const l = []; for (let m = de.slice(0, 7); m <= ate.slice(0, 7); m = mais(m + '-28', 5).slice(0, 7)) l.push(m); return l; }

/* depois da TROCA feita no histórico: `registros` = [{ venda, dia, motoboy, repasse, estorno, frete, estado }] do período. A rodada completa
   substitui o período inteiro; a com erros só acrescenta — a venda que não chegou a ser olhada segue como estava, e o dia segue por ler */
function guardar(dir, de, ate, registros, o) {
  const opc = o || {}, quando = new Date(opc.agora == null ? Date.now() : opc.agora).toISOString();
  if (!DIA.test(de) || !DIA.test(ate) || de > ate) return;
  for (const mes of mesesEntre(de, ate)) {
    const j = lerMes(dir, mes);
    if (opc.completo === true) {
      for (const k of Object.keys(j.vendas)) if (j.vendas[k].dia >= de && j.vendas[k].dia <= ate && !j.vendas[k].loja) delete j.vendas[k];   /* (a direta do ML, com `loja`, é do acerto: a rodada do Bling não a conhece) */
      for (let d = mes + '-01'; d.slice(0, 7) === mes; d = mais(d, 1)) if (d >= de && d <= ate) j.dias[d] = { lido: quando };
    }
    for (const r of registros) if (r.dia.slice(0, 7) === mes) { const { venda, ...x } = r; j.vendas[venda] = x; }
    gravarMes(dir, mes, j);
  }
}
/* só as vendas dadas, sem mexer no resto do mês (o acerto da madrugada) */
function anotar(dir, registros) {
  for (const mes of new Set(registros.map((r) => r.dia.slice(0, 7)))) { const j = lerMes(dir, mes); for (const r of registros) if (r.dia.slice(0, 7) === mes) { const { venda, ...x } = r; j.vendas[venda] = x; } gravarMes(dir, mes, j); }
}
/* as vendas do período → Map(venda → a ficha dela) */
function vendasDe(dir, de, ate) {
  const m = new Map();
  for (const mes of mesesEntre(de, ate)) for (const [venda, x] of Object.entries(lerMes(dir, mes).vendas)) if (ehObj(x) && x.dia >= de && x.dia <= ate) m.set(venda, x);
  return m;
}

module.exports = { guardar, anotar, vendasDe, lerMes, PASTA };
