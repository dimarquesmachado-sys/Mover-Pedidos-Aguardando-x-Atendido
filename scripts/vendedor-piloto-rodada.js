'use strict';
/* RODADA DE DEMONSTRAÇÃO do Vendedor Piloto 01 (13/12/2026) — dados FICTÍCIOS, nada real, nada executa.
   O ChatGPT (revisão do #1301): "Mostrar uma tabela com os 10 produtos fictícios … valor atual, o proposto, a ação, o
   motivo numérico, o risco, o dado faltante e a decisão da gaiola. Fechar os totais da carteira … Diferenciar previsão,
   resultado observado e efeito incremental."

   Uso: node scripts/vendedor-piloto-rodada.js   (escreve a tabela em Markdown no terminal; sem rede, sem disco da empresa)
   O diário do vendedor (previsão → decisão do dono → resultado) é a próxima peça; aqui a rodada só mostra o que ele faria. */

const fs = require('fs');
const os = require('os');
const path = require('path');
const V = require('../lib/vendedor-piloto');
const CFG = require('../lib/agente-preco-config');
const { medirMargem } = require('./fixtures/vendedor-piloto/tarifa-ficticia');
const FIX = require('./fixtures/vendedor-piloto/cenarios.json');

const AGORA = Date.parse('2026-12-13T15:00:00Z');
const ADS = { dia: 50, mes: 1500, usado_dia: 0, usado_mes: 0, reservado: 0 };
const EXP = { teto_dia: 10, teto_total: 150, prazo_dias: 14, cliques_max: 300, teto_carteira: 300 };

function rodar() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vendedor-rodada-'));
  try {
    fs.writeFileSync(path.join(tmp, CFG.ARQUIVO), JSON.stringify({ modo: 'sombra', empresa: 'girassol', regime: 'simples', piso_margem_pct: 10,
      piso_margem_rs: 5, skus: FIX.carteira.map((f) => f.sku), prazo_dias_padrao: 60 }));
    const config = CFG.carregar(tmp, { empresa: 'girassol', env: {} });
    return V.analisar({ empresa: 'girassol', config, fichas: JSON.parse(JSON.stringify(FIX.carteira)), medirMargem, ads_limite: ADS, experimental: EXP,
      historico: [], acoes_hoje: 0, agora: AGORA });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

const rs = (v) => (v == null ? '—' : 'R$ ' + Number(v).toFixed(2).replace('.', ','));
const cel = (t) => String(t == null ? '—' : t).replace(/\|/g, '/').replace(/\n/g, ' ');

function tabela(r) {
  const linhas = [];
  linhas.push('| SKU | Curva | Estratégia | Preço (atual → proposto) | Ads/dia (atual → proposto) | Ações | Motivo numérico | Risco/mês | Dado faltante | Gaiola |');
  linhas.push('|---|---|---|---|---|---|---|---|---|---|');
  for (const c of r.cartoes) {
    const num = c.justificativa.filter((j) => typeof j.valor === 'number').slice(0, 4).map((j) => j.dado + ' ' + j.valor).join('; ');
    const acoes = Object.entries(c.acoes).filter(([, v]) => v).map(([k, v]) => k + ' ' + v).join(', ');
    const g = c.gaiola;
    const gaiola = [g.preco && ('preço ' + g.preco.codigo + (g.preco.adotada ? ' (adotada)' : '')), g.ads && ('Ads ' + g.ads.codigo + (g.ads.revalidado ? ' (conferido no preço final)' : '')),
      g.promocao && ('promoção ' + g.promocao.codigo), g.experimental && ('experimental ' + g.experimental.codigo)].filter(Boolean).join('; ') || '—';
    const falta = c.estrategia === 'FALTAM_DADOS' ? c.problemas.join('; ') : '—';
    const risco = c.risco.perda_maxima_mes != null ? rs(c.risco.perda_maxima_mes) : 'não estimável';
    linhas.push('| ' + [c.sku, c.curva, c.estrategia, rs(c.preco.atual) + ' → ' + rs(c.preco.sugerido), rs(c.ads.atual) + ' → ' + rs(c.ads.sugerido), acoes, num || '—', risco, falta, gaiola].map(cel).join(' | ') + ' |');
  }
  return linhas.join('\n');
}

function totais(r) {
  const p = r.ads.plano || {};
  return [
    '| Totais da carteira (Ads, R$/dia) | Valor |', '|---|---|',
    '| Orçamento de hoje (soma dos cartões) | ' + rs(r.ads.atual) + ' |',
    '| Proposto (soma dos cartões, sem a verba experimental) | ' + rs(r.ads.sugerido) + ' |',
    '| Verba experimental pedida (aguardando o dono) | ' + rs(r.ads.experimental_pedido) + '/dia |',
    '| Otimizador — orçamento de hoje dos que ele avaliou | ' + rs(p.orcamento_atual) + ' |',
    '| Otimizador — verba adicional disponível | ' + rs(p.saldo) + ' |',
    '| Otimizador — aumentos / reduções | ' + rs(p.aumentos) + ' / ' + rs(p.reducoes) + ' |',
    '| Otimizador — total proposto | ' + rs(p.total) + ' |',
    '| Teto absoluto do agente | ' + (p.teto_dia == null ? 'sem teto total (a gaiola integrada vai exigir)' : rs(p.teto_dia)) + ' |',
    '| Verba experimental — pote / comprometido (aguardando o dono) | ' + rs(r.experimental && r.experimental.pote) + ' / ' + rs(r.experimental && r.experimental.comprometido) + ' |',
  ].join('\n');
}

if (require.main === module) {
  const r = rodar();
  console.log('# Vendedor Piloto 01 — rodada de demonstração (dados fictícios, ' + r.modo + ', IA ' + r.ia + ')\n');
  console.log(tabela(r) + '\n');
  console.log(totais(r) + '\n');
  console.log('**Previsão × observado × incremental:** os números acima são PREVISÃO do que o vendedor faria (nada executado; `executado: false` em todo cartão). ' +
    'Resultado observado: nenhum (não há dado real). Efeito incremental: não mensurável em sombra — só no experimento controlado (Fase 6).');
}

module.exports = { rodar, tabela, totais };
