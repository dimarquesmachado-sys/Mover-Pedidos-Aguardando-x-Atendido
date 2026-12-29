'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   AGENTES DE PREÇO — AS ESTRATÉGIAS (13/12/2026). Desenho: docs/AGENTES-PRECO.md.

   Estratégia é quem PROPÕE. Não julga nada (a gaiola julga) e não mexe em nada (a mão mexe). Recebe o que foi observado
   de UM anúncio e devolve zero ou mais propostas, cada uma com o motivo escrito com os números que a levaram a ela.

   As duas primeiras, as que não precisam de IA e servem de régua pra todas as outras:
     controle   nunca propõe nada. É o grupo de comparação da liga: sem ele não dá pra saber se uma estratégia ganhou
                dinheiro ou se a semana é que foi boa;
     cobertura  o pedido do dono, 13/12: "tem 100 peças para vender em um mês ou em 6 meses e eles controlarem ali".
                Cobertura = estoque ÷ venda por dia. Vendendo devagar demais pro prazo (cobertura acima do prazo com a
                tolerância) → baixa um passo; rápido demais (abaixo) → sobe um passo; dentro → não mexe.
                O passo é pequeno de propósito (3%): quem decide se pode é a gaiola, e o efeito de cada passo aparece
                no ritmo das semanas seguintes.

   A IA entra como mais uma estratégia, com o mesmo contrato — num PR próprio, depois da sombra.

   SEM DADO, SEM PROPOSTA: faltou estoque, ritmo, preço ou prazo → nenhuma proposta e o `pulou` diz por quê (a rodada
   registra isso no resumo, não no diário de decisões — nada foi proposto).
   ───────────────────────────────────────────────────────────────────────────── */

const PADROES_COBERTURA = { tolerancia_pct: 20, passo_pct: 3 };

function _n(v) { return (typeof v === 'number' && isFinite(v)) ? v : null; }
/* 28/12 (Codex A147): o centavo é arredondado pro lado do preço de hoje — o passo nunca passa do que foi pedido (99,99 + 5% dá 104,98, não 104,99) */
const _ateOPasso = (v, sobe) => (sobe ? Math.floor(v * 100 + 1e-6) : Math.ceil(v * 100 - 1e-6)) / 100;

function _base(obs) {
  return { empresa: obs.empresa, sku: obs.sku, canal: obs.canal, anuncio: obs.anuncio, acao: 'preco', preco_atual: obs.preco_atual };
}

function controle() { return { propostas: [], pulou: null }; }

/**
 * obs: { empresa, sku, canal, anuncio, preco_atual, saldo, venda_dia, prazo_dias }
 * params: { tolerancia_pct, passo_pct }
 */
function cobertura(obs, params) {
  const o = obs || {};
  const prm = Object.assign({}, PADROES_COBERTURA, params || {});
  const falta = [];
  const preco = _n(o.preco_atual), saldo = _n(o.saldo), ritmo = _n(o.venda_dia), prazo = _n(o.prazo_dias);
  if (preco == null || preco <= 0) falta.push('preço de hoje');
  if (saldo == null || saldo < 0) falta.push('estoque');
  if (ritmo == null || ritmo < 0) falta.push('venda por dia');
  if (prazo == null || prazo <= 0) falta.push('prazo');
  if (falta.length) return { propostas: [], pulou: 'sem dado: ' + falta.join(', ') };
  if (saldo === 0) return { propostas: [], pulou: 'sem estoque' };
  const tol = prm.tolerancia_pct / 100, passo = prm.passo_pct / 100;
  const cob = ritmo > 0 ? saldo / ritmo : Infinity;
  const txtCob = isFinite(cob) ? (Math.round(cob * 10) / 10) + ' dias' : 'sem venda no período';
  let novo = null, sentido = null;
  if (cob > prazo * (1 + tol)) { novo = _ateOPasso(preco * (1 - passo), false); sentido = 'baixar'; }
  else if (cob < prazo * (1 - tol)) { novo = _ateOPasso(preco * (1 + passo), true); sentido = 'subir'; }
  if (novo == null || Math.round(novo * 100) === Math.round(preco * 100)) return { propostas: [], pulou: null };
  const motivo = saldo + ' em estoque, ' + (Math.round(ritmo * 100) / 100) + ' por dia → cobertura de ' + txtCob + ' pra um prazo de ' + prazo +
    ' dias (±' + prm.tolerancia_pct + '%): ' + sentido + ' ' + prm.passo_pct + '% (' + preco.toFixed(2) + ' → ' + novo.toFixed(2) + ')';
  return { propostas: [Object.assign(_base(o), { preco_novo: novo, estrategia: 'cobertura', motivo })], pulou: null };
}

const ESTRATEGIAS = { controle, cobertura };

module.exports = { ESTRATEGIAS, controle, cobertura, PADROES_COBERTURA };
