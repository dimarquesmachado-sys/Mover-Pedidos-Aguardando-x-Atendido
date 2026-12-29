'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   VENDEDOR PILOTO — A GAIOLA UNIFICADA (15/12/2026). Etapa 2 da revisão consolidada do ChatGPT (14/12), trazida pelo dono:
   "Criar uma conferência final única no servidor … A decisão final deverá considerar o conjunto completo de alterações
   propostas para o produto e para a carteira. O sistema deverá impedir que uma ação aprovada individualmente produza um
   resultado inadequado quando combinada com outra." Desenho: docs/GIRASSOL-ADS-PILOTO.md.

   A PORTA ÚNICA entre o que o vendedor recomenda e o que o dono vê/aprova. Entra o resultado do vendedor
   (lib/vendedor-piloto.js) — os cartões com os valores FINAIS — e sai o mesmo resultado CONFERIDO:
     1. o PRODUTO inteiro: no máximo UMA mudança por produto e ciclo (preço, promoção ou verba a mais) — duas juntas, a
        verba a mais cai (uma mudança por vez, pra se saber o que causou o quê). Carteira em Controle não chega aqui (o
        vendedor não roda pra ela) e o anúncio parado já sai do vendedor sem promoção nem verba nova;
     2. a CARTEIRA: os orçamentos FINAIS dos cartões (não a proposta do otimizador antes das validações) passam pela
        gaiola da verba (lib/ads-gaiola.js — limites totais, consumo, reservas, exposição até o fim do mês);
     3. o que a gaiola corta volta pro CARTÃO, e a manchete, o texto, a ação e o risco são refeitos a partir do valor
        autorizado — o dono nunca vê "aumentar pra R$ 21" quando o autorizado é R$ 12.
   O preço já foi julgado pela gaiola de preço dentro do vendedor (lib/agente-preco-gaiola.js: piso, frequência,
   anúncio, automatização); aqui ele é conferido de novo só nas COMBINAÇÕES.

   Nada executa: o resultado vai pro diário (lib/vendedor-diario.js) com o id da reserva.
   ───────────────────────────────────────────────────────────────────────────── */

const crypto = require('crypto');
const adsGaiola = require('./ads-gaiola');
const { refazerCombinado } = require('./vendedor-piloto');
const EMPRESAS = require('./empresas');

function _n(v) { return typeof v === 'number' && Number.isFinite(v) ? v : null; }
function _r(v) { return Math.round(v * 100) / 100; }
function _chave(e) { const c = e ? EMPRESAS.canonico(String(e)) : null; return c ? String(c) : ''; }
const SEM_PROPOSTA = ['FORA_DA_LISTA', 'FALTAM_DADOS'];
/* o PEDIDO de verba experimental (começar ou retomar um teste) vai à parte, pro dono. A redução de um teste que já roda não é pedido de verba: é mudança
   como as outras, e entra na proposta com a foto da base (28/12, Codex #2437: o cartão mandava R$ 15 → R$ 10 por dia e a proposta saía vazia) */
const pedeVerbaDeTeste = (c) => c.estrategia === 'VERBA_EXPERIMENTAL' && (_n(c.ads.sugerido) || 0) >= (_n(c.ads.atual) || 0);
/* (GPT 14/12 — caso 03, a parte do executor) a proposta vale por pouco tempo: depois disso, a rodada é refeita */
const VALIDADE_PADRAO_H = 24;
const VALIDADE_MAX_H = 72;
const _c = (v) => Math.round(v * 100);

/* a manchete de Ads refeita a partir do valor AUTORIZADO */
function _refazerAds(card, autorizado, motivo) {
  const atu = _n(card.ads.atual) || 0;
  card.ads.sugerido = autorizado;
  if (!['AUMENTAR_ADS', 'MANTER_CAMPANHA', 'REDUZIR_ADS', 'NADA_A_FAZER'].includes(card.estrategia)) {
    /* manchete de preço/estoque: ela fica; a ação de Ads, a contribuição, o risco e a parada do CONJUNTO são refeitos com
       o valor autorizado (Codex #1320) */
    card.acoes.ads = autorizado > atu ? 'AUMENTAR' : autorizado < atu ? 'REDUZIR' : 'SEM_EXPANSAO';
    refazerCombinado(card);
    return;
  }
  if (autorizado > atu) {
    card.estrategia = 'AUMENTAR_ADS'; card.acoes.ads = 'AUMENTAR';
    card.estrategia_texto = 'aumentar o Ads pra R$ ' + autorizado + '/dia (' + motivo + ')';
    card.risco = { perda_maxima_mes: _r((autorizado - atu) * 30), texto: 'a verba a mais por mês, se não vender nada a mais' };
  } else if (autorizado < atu) {
    card.estrategia = 'REDUZIR_ADS'; card.acoes.ads = 'REDUZIR';
    card.estrategia_texto = 'reduzir o Ads pra R$ ' + autorizado + '/dia (' + motivo + ')';
  } else {
    card.estrategia = atu > 0 ? 'MANTER_CAMPANHA' : 'NADA_A_FAZER'; card.acoes.ads = 'SEM_EXPANSAO';
    card.estrategia_texto = (atu > 0 ? 'manter a campanha como está' : 'manter tudo como está') + ' (' + motivo + ')';
    card.contribuicao_adicional = { valor_mes: 0, texto: 'nada muda' };
    card.risco = { perda_maxima_mes: 0, texto: 'nenhuma mudança' };
    card.oportunidades = [];
  }
}

/**
 * o: { empresa, dir (a pasta da empresa — o livro de reservas), analise (o retorno de vendedor-piloto.analisar),
 *      limites, consumo, fora_do_piloto (os de lib/ads-gaiola.js), rodada?, agora? }
 * Devolve { decisao, codigo?, motivo, cartoes (CONFERIDOS — cópias), combinacoes (o que caiu por combinação),
 *           verba: { decisao, codigo, motivo, excesso?, contas, reserva }, reserva_id }.
 */
async function conferir(o) {
  const x = o || {};
  const chave = _chave(x.empresa);
  if (!chave) return { decisao: 'RECUSADA', motivo: 'empresa fora do cadastro: ' + x.empresa, cartoes: [] };
  const a = x.analise;
  if (!a || !Array.isArray(a.cartoes)) return { decisao: 'RECUSADA', motivo: 'sem a análise do vendedor', cartoes: [] };
  if (_chave(a.empresa) !== chave) return { decisao: 'RECUSADA', codigo: 'EMPRESA_DIVERGENTE', motivo: 'a análise é de outra empresa (' + a.empresa + ')', cartoes: [] };
  if (a.rodou === false) return { decisao: 'RECUSADA', motivo: 'o vendedor não rodou: ' + (a.motivo || '?'), cartoes: [] };
  if (a.modo !== 'sombra' || a.ia !== 'desligada') return { decisao: 'RECUSADA', motivo: 'esta fase só confere o vendedor em SOMBRA com a IA desligada', cartoes: [] };
  const cartoes = JSON.parse(JSON.stringify(a.cartoes));
  const combinacoes = [];

  /* 1. o produto inteiro: uma mudança por vez */
  for (const c of cartoes) {
    if (SEM_PROPOSTA.includes(c.estrategia) || c.estrategia === 'VERBA_EXPERIMENTAL') continue;
    const mudaPreco = _n(c.preco.sugerido) != null && _n(c.preco.atual) != null && c.preco.sugerido !== c.preco.atual;
    const maisVerba = (_n(c.ads.sugerido) || 0) > (_n(c.ads.atual) || 0);
    if (mudaPreco && maisVerba) {
      combinacoes.push({ sku: c.sku, codigo: 'UMA_MUDANCA_POR_VEZ', motivo: 'preço (R$ ' + c.preco.atual + ' → R$ ' + c.preco.sugerido + ') e verba a mais no mesmo ciclo: a verba a mais cai' });
      _refazerAds(c, _n(c.ads.atual) || 0, 'uma mudança por vez');
    }
  }

  /* 2. a carteira: os orçamentos FINAIS dos cartões pela gaiola da verba */
  const plano = a.ads && a.ads.plano_otimizador;
  const porSku = new Map(cartoes.map((c) => [c.sku, c]));
  let verba = null;
  if (plano && Array.isArray(plano.propostas) && plano.propostas.length) {
    const propostas = plano.propostas.map((p) => {
      const c = porSku.get(p.sku);
      /* o valor FINAL do cartão (sem cartão, ou cartão sem proposta, fica no orçamento de hoje) */
      const fin = c && !SEM_PROPOSTA.includes(c.estrategia) && _n(c.ads.sugerido) != null ? c.ads.sugerido : p.orcamento_atual;
      return Object.assign({}, p, { ads_dia: fin });
    });
    verba = await adsGaiola.conferir({ empresa: chave, dir: x.dir, plano: Object.assign({}, plano, { empresa: chave, propostas }),
      limites: x.limites, consumo: x.consumo, fora_do_piloto: x.fora_do_piloto, rodada: x.rodada, agora: x.agora });
    /* 3. o que a gaiola cortou volta pro cartão */
    for (const p of verba.propostas || []) {
      const c = porSku.get(p.sku);
      if (!c || SEM_PROPOSTA.includes(c.estrategia)) continue;
      c.gaiola.verba = { codigo: p.codigo, pedido: _n(c.ads.sugerido), autorizado: p.ads_dia, motivo: p.codigo && p.codigo !== 'OK' && /^(GAIOLA|CONSUMO|EMPRESA)/.test(p.codigo) ? p.motivo : '' };
      if (p.ads_dia !== c.ads.sugerido) _refazerAds(c, p.ads_dia, 'gaiola da verba: ' + p.codigo);
    }
    if (verba.decisao === 'RECUSADA') {
      return { decisao: 'RECUSADA', codigo: verba.codigo, motivo: 'gaiola da verba: ' + verba.motivo, cartoes: [], combinacoes, verba };
    }
  }

  const decisao = !verba ? 'ACEITA' : verba.decisao;
  /* (GPT 14/12 — caso 03) a PROPOSTA que o dono aprova: id, validade e a FOTO da base (preço e orçamento de hoje) de cada
     produto que muda. Antes de qualquer aplicação, `reconferir()` compara a foto com o estado de agora — venceu ou a base
     mudou, a proposta morre e a rodada é refeita (com a gaiola de novo). */
  const agora = typeof x.agora === 'number' ? x.agora : Date.now();
  const horas = _n(x.validade_horas) != null && x.validade_horas > 0 ? Math.min(x.validade_horas, VALIDADE_MAX_H) : VALIDADE_PADRAO_H;
  const itens = cartoes.filter((c) => !pedeVerbaDeTeste(c) && !SEM_PROPOSTA.includes(c.estrategia) &&
    ((_n(c.preco.sugerido) != null && c.preco.sugerido !== c.preco.atual) || (_n(c.ads.sugerido) != null && c.ads.sugerido !== c.ads.atual)))
    .map((c) => ({ sku: c.sku, base: { preco: _n(c.preco.atual), ads: _n(c.ads.atual) }, alvo: { preco: _n(c.preco.sugerido), ads: _n(c.ads.sugerido) } }));
  const proposta = { id: chave + '-' + crypto.randomUUID(), empresa: chave, criada_em: new Date(agora).toISOString(),
    valida_ate: new Date(agora + horas * 3600000).toISOString(), reserva_id: verba && verba.reserva ? verba.reserva.id : null, reserva_versao: verba && verba.reserva ? verba.reserva.versao : null, itens };
  return {
    decisao, codigo: verba ? verba.codigo : undefined,
    motivo: (combinacoes.length ? combinacoes.length + ' combinação(ões) desfeita(s); ' : '') + (verba ? 'verba: ' + verba.motivo : 'sem campanha no plano'),
    cartoes, combinacoes,
    verba: verba ? { decisao: verba.decisao, codigo: verba.codigo, motivo: verba.motivo, excesso: verba.excesso, contas: verba.contas, reserva: verba.reserva } : null,
    reserva_id: verba && verba.reserva ? verba.reserva.id : null,
    reserva_versao: verba && verba.reserva ? verba.reserva.versao : null,   /* 28/12 (Codex A130): pra soltar a reserva, o id e a versão */
    proposta,
  };
}

/**
 * Antes de aplicar: a proposta ainda vale? o: { proposta (a de `conferir`), atual: [{ sku, preco, ads }] (o estado de AGORA,
 * lido da fonte), agora? }. Devolve { ok, codigo, itens: [{ sku, codigo }] }:
 *   · EXPIRADA — passou da validade: refazer a rodada;
 *   · BASE_MUDOU — o preço ou o orçamento de agora não é o da foto: aplicar a proposta antiga levaria a outro lugar (GPT 03);
 *   · NAO_SEI — o estado de agora daquele produto não veio: não aplica;
 *   · JA_APLICADO — já está no alvo: nada a fazer;  · OK — pode seguir (pra gaiola de novo, nunca direto).
 * `ok` só é verdadeiro com TODOS os itens OK ou JA_APLICADO.
 */
function reconferir(o) {
  const x = o || {};
  const p = x.proposta;
  const formaOk = p && typeof p.id === 'string' && p.id && Array.isArray(p.itens) && !Number.isNaN(Date.parse(p.valida_ate)) &&
    p.itens.every((i) => i && typeof i.sku === 'string' && i.base && i.alvo);
  if (!formaOk) return { ok: false, codigo: 'INVALIDA', itens: [] };
  const agora = typeof x.agora === 'number' ? x.agora : Date.now();
  if (agora > Date.parse(p.valida_ate)) return { ok: false, codigo: 'EXPIRADA', itens: p.itens.map((i) => ({ sku: i.sku, codigo: 'EXPIRADA' })) };
  const deAgora = new Map((Array.isArray(x.atual) ? x.atual : []).filter((a) => a && typeof a.sku === 'string').map((a) => [a.sku, a]));
  const igual = (a, b) => (a == null && b == null) || (_n(a) != null && _n(b) != null && _c(a) === _c(b));
  const itens = p.itens.map((i) => {
    const a = deAgora.get(i.sku);
    if (!a || (i.base.preco != null && _n(a.preco) == null) || (i.base.ads != null && _n(a.ads) == null)) return { sku: i.sku, codigo: 'NAO_SEI' };
    if (igual(a.preco, i.alvo.preco) && igual(a.ads, i.alvo.ads)) return { sku: i.sku, codigo: 'JA_APLICADO' };
    if (!igual(a.preco, i.base.preco) || !igual(a.ads, i.base.ads)) return { sku: i.sku, codigo: 'BASE_MUDOU' };
    return { sku: i.sku, codigo: 'OK' };
  });
  const ok = itens.every((i) => i.codigo === 'OK' || i.codigo === 'JA_APLICADO');
  return { ok, codigo: ok ? 'OK' : (itens.find((i) => i.codigo === 'BASE_MUDOU') ? 'BASE_MUDOU' : 'NAO_SEI'), itens };
}

module.exports = { conferir, reconferir, VALIDADE_PADRAO_H, VALIDADE_MAX_H };
