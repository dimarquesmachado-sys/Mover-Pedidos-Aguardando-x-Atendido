'use strict';
/* 15/12 (Codex A092/A093) — AS DESPESAS DO PERÍODO DE PRODUÇÃO, pros testes dos cards de cima.
   Os cards Lucro Bruto e Taxas e Fretes leem as despesas do ML e da Shopee por `despesasDoPeriodo()` (a mesma entrada
   do cache que o detalhe desenha) e escrevem o aviso de PARCIAL por `avisoDespParcial()`. Este ajudante recorta as duas
   da tela da empresa e as monta com o cache de um período só (o 'a|b'), no estado pedido:
     ml:  objeto de categorias (resposta lida, com a coleta feita) | 'carregando' | 'falha' | 'sem_cobertura'
     shp: número (o que saiu da carteira, coleta feita) | 'carregando' | 'falha' | 'sem_cobertura' | 'nao_aplica'
     tk:  número (o que as devoluções do TikTok custaram; 01/01/2027) | 'carregando' | 'falha' | 'sem_cobertura' | 'nao_aplica'
   Sem nada: as três lidas e zeradas (zero CONFIRMADO). */
const assert = require('assert');

function despesasDaTela(js) {
  const a = js.indexOf('function _despCk(){'), b = js.indexOf('function despesasMLper(){', a);
  assert.ok(a >= 0 && b > a, 'não achei as despesas do período (despesasDoPeriodo) na tela');
  const bloco = js.slice(a, b);
  return function montar(est) {
    const e = est || {};
    const ml = e.ml === undefined ? {} : e.ml, shp = e.shp === undefined ? 0 : e.shp, tk = e.tk === undefined ? 0 : e.tk;
    const CK = 'a|b';
    const mlbCache = {}, mlbFalha = {}, shpCache = {}, shpFalha = {}, tkCache = {}, tkFalha = {};
    if (typeof tk === 'number') tkCache[CK] = { ok: true, custo_total: tk }; else if (tk === 'falha') tkFalha[CK] = Date.now();
    else if (tk === 'sem_cobertura' || tk === 'nao_aplica') tkCache[CK] = { ok: false, indisponivel: 'x', custo_total: null, sem_canal: tk === 'nao_aplica' || undefined };
    if (ml && typeof ml === 'object') mlbCache[CK] = { ok: true, categorias: ml, atualizado: '2026-12-15T03:00:00Z' };
    else if (ml === 'falha') mlbFalha[CK] = Date.now();
    else if (ml === 'sem_cobertura') mlbCache[CK] = { ok: true, categorias: {}, atualizado: null };
    if (typeof shp === 'number') shpCache[CK] = { ok: true, carteira: { sai_do_bolso: shp }, atualizado: { carteira: '2026-12-15T03:00:00Z' } };
    else if (shp === 'falha') shpFalha[CK] = Date.now();
    else if (shp === 'sem_cobertura') shpCache[CK] = { ok: true, carteira: {}, atualizado: { carteira: null } };
    const janela = { __CAPAC: shp === 'nao_aplica' ? { shopeeResumo: false } : {} };
    return new Function('intervalo', '_mlbCache', '_mlbFalha', '_shpCache', '_shpFalha', '_tkCache', '_tkFalha', 'window',
      bloco + '\nreturn { despesasDoPeriodo, avisoDespParcial, linhaParcial };')(() => ({ de: 'a', ate: 'b' }), mlbCache, mlbFalha, shpCache, shpFalha, tkCache, tkFalha, janela);
  };
}

module.exports = { despesasDaTela };
