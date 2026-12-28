'use strict';
/* 28/12/2026 — A CONSULTA `extrato_leroy` DO CONECTOR DE LEITURA. O dono: "Tem q dar um jeito pra vc entrar xom o conector e ver tudo leitura 100%" e "consegue baixar o leroy
   merlin daí?". O extrato do portal já é lido toda madrugada (lib/checkout/mirakl-extrato); aqui qualquer conversa vê pedido a pedido o que a Leroy cobrou, o que pagou, e qual venda
   do extrato falta no dashboard. Lê o que está guardado: não vai à Leroy, ao Bling nem ao banco. Só o número do pedido e valores: o extrato não tem o comprador.
     ficha(propEmpresa) → { name, description, inputSchema }
     consultar({ id, chave, pagina?, guardado? }) → { ok, lido_em, pedidos: [...], … } | { ok: false, erro } */
const NOME = 'extrato_leroy', POR_PAGINA = 200;
const cent = (v) => Math.round(v * 100) / 100, n = (v) => (Number.isFinite(v) ? v : 0);
const ficha = (emp) => ({ name: NOME, description: 'O extrato do portal da Leroy Merlin, lido pela API toda madrugada: cada pedido com a venda, o frete que ela repassa, a comissão cobrada, o estorno e a situação contra o dashboard (conferida, com estorno, ou uma que está no extrato e falta no dashboard), quanto já foi pago e quanto falta receber, mais a mensalidade. Use pra conferir a Leroy sem pedir print do portal. Sem dado de cliente.',
  inputSchema: { type: 'object', properties: { empresa: emp, pagina: { type: 'integer', description: 'a página dos pedidos (começa em 1; veja total_paginas)' } }, required: ['empresa'] } });

const DIZ = { conferida: 'conferida: a comissão do dashboard é a cobrada', estornada: 'estornada ao cliente: no dashboard a venda está com o prejuízo (o que a Leroy devolveu conta junto da comissão, e a peça como perdida)', estorno: 'com um estorno que não fecha: a venda no dashboard ficou como estava', incompleta: 'com um lançamento sem valor ou avulso: a venda no dashboard ficou como estava', outro_valor: 'o valor dos produtos no dashboard é outro',
  duplicada: 'dois pedidos do Bling pra a mesma venda', fora: 'está no dashboard, e o extrato ainda não tem a comissão', achada: 'está no dashboard, em outro canal ou com data de mais de 400 dias (veja no_dashboard)', falta_no_dashboard: 'está no extrato da Leroy e não está no dashboard', estornada_fora_do_dashboard: 'estornada inteira, e fora do dashboard' };
function consultar({ id, chave, pagina, guardado }) {
  const pag = pagina == null || pagina === '' ? 1 : Number(pagina); if (!Number.isInteger(pag) || pag < 1) return { ok: false, empresa: id, erro: '`pagina` é um número inteiro, de 1 em diante' };
  const g = (guardado || require('./checkout/mirakl-extrato').guardado)(chave);
  if (!g.ligado) return { ok: false, empresa: id, erro: 'esta empresa não tem a leitura da Leroy ligada (faltam as variáveis dela no Render)' };
  const e = g.extrato && g.extrato.portais && g.extrato.portais.leroy; if (!e) return { ok: false, empresa: id, erro: 'o extrato da Leroy ainda não foi lido nenhuma vez' };
  const l = Object.entries(e.pedidos || {}).map(([pedido, p]) => Object.assign({ pedido, dia: p.dia || null, venda: n(p.venda), frete_repassado: n(p.frete), comissao: n(p.comissao), estorno: n(p.estorno), comissao_devolvida: n(p.comissao_devolvida), outras_taxas: n(p.taxas), cobrado_a_parte: n(p.avulso),
    ficou_pra_loja: cent(n(p.venda) + n(p.frete) - n(p.comissao) - n(p.estorno) + n(p.comissao_devolvida) - n(p.taxas) - n(p.avulso)), ja_pago: n(p.ja_pago), a_receber: n(p.a_receber), situacao: DIZ[p.situacao] || null }, p.no_dashboard ? { no_dashboard: p.no_dashboard } : {})).sort((a, b) => String(b.dia).localeCompare(String(a.dia)) || a.pedido.localeCompare(b.pedido));
  const paginas = Math.max(1, Math.ceil(l.length / POR_PAGINA)); if (pag > paginas) return { ok: false, empresa: id, erro: 'não existe a página ' + pag + ': são ' + paginas };
  return { ok: true, empresa: id, lido_em: g.extrato.em || null, resumo: g.extrato.resumo || null, total_de_pedidos: l.length, por_situacao: l.reduce((t, x) => { const k = x.situacao || 'sem situação'; t[k] = (t[k] || 0) + 1; return t; }, {}),
    mensalidade: n(e.mensalidade), ja_pago: n(e.pago) || n(e.linhas_pagas), a_receber: n(e.a_receber), lancamentos_avulsos: e.outros || {}, linhas_sem_valor: n(e.sem_valor), pagina: pag, total_paginas: paginas, pedidos: l.slice((pag - 1) * POR_PAGINA, pag * POR_PAGINA),
    leia: 'É o último extrato guardado (`lido_em`), dos últimos 400 dias, em reais. `dia` = o do primeiro lançamento do pedido na Leroy, que não é o dia da venda. `ficou_pra_loja` não desconta a etiqueta, o imposto nem o custo do produto. Estar no extrato não é ter sido pago: `ja_pago` e `a_receber` de cada pedido dizem. `lancamentos_avulsos` = o que não é de venda nem mensalidade, pelo nome que a Leroy dá. A comissão é 18% de produtos mais frete (19,5% na Venda Assistida: docs/TARIFAS-MARKETPLACES.md).' };
}
module.exports = { NOME, ficha, consultar, DIZ, POR_PAGINA };
