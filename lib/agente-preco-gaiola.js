'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   AGENTES DE PREÇO — A GAIOLA (13/12/2026). Desenho: docs/AGENTES-PRECO.md.

   O dono, 13/12: "ter essa gaiola aí … Qualquer errinho aí gera prejuízo." A gaiola é CÓDIGO, fora da IA: a estratégia
   (regra fixa ou IA) só PROPÕE; esta peça julga cada proposta contra as travas da empresa e devolve UMA decisão. Nenhuma
   proposta vira mudança no anúncio sem passar por aqui, e nada aqui depende de a IA "se comportar".

   AS DECISÕES (a matriz de saídas — todo código abaixo sai de exatamente um ramo e tem teste):
     nada      a proposta não muda nada (preço igual)                                        SEM_MUDANCA
     recusar   resposta CONCLUSIVA de que não pode (piso, lista, variação, anúncio travado…)  ver CODIGOS
     adiar     NÃO SEI — falta um dado (margem, estoque, situação do anúncio, histórico…).
               "Não sei" nunca vira "pode": volta na próxima rodada, quando o dado existir
     sombra    passou — modo sombra: o diário registra o que faria, ninguém mexe no anúncio
     aprovar   passou — modo aprovação: fica esperando o dono
     executar  passou — modo autônomo (só tem efeito quando a "mão" da ação existir; até lá a rodada registra SEM_MAOS)

   AS TRAVAS, na ordem em que são conferidas:
     1. o modo efetivo (arquivo da empresa + freio da env) e a configuração conferida (lib/agente-preco-config.js);
     2. a proposta bem formada e DESTA empresa; ação, canal e SKU dentro do que o dono liberou (lista branca);
     3. preço atual conhecido; preço novo em centavos; variação dentro do `variacao_max_pct`;
     4. o anúncio: ativo; no Mercado Livre, SEM automatização de preço (desde 18/03/2026 o ML bloqueia/ignora preço por
        API em anúncio automatizado — mexer seria brigar com a automação dele); FORA de promoção (no ML, baixar o preço
        abaixo da oferta ELIMINA a promoção; mexer em preço de anúncio em campanha fica pra peça de promoções);
     5. a frequência: nenhuma mudança no mesmo anúncio antes de `intervalo_min_horas`; no máximo `acoes_max_dia`
        mudanças por dia na empresa (o que foi SIMULADO em sombra conta igual — a sombra tem que ser fiel);
     6. baixar preço exige estoque conhecido e > 0; no Simples com teto de receita, baixar preço perto do teto é recusado;
     7. a MARGEM no preço novo (lib/agente-preco-margem.js) acima do piso em % e em R$ (e do piso pós-Ads, se houver).
        Exceção única: abaixo do piso, mas MELHOR que a margem no preço de hoje (medida também) — subir um preço que já
        está abaixo do piso é andar na direção certa.
   ───────────────────────────────────────────────────────────────────────────── */

const CODIGOS = {
  OK: { decisao: null, texto: 'passou em todas as travas' },
  SEM_MUDANCA: { decisao: 'nada', texto: 'o preço proposto é o preço de hoje' },
  DESLIGADO: { decisao: 'recusar', texto: 'os agentes estão desligados nesta empresa' },
  CONFIG_INVALIDA: { decisao: 'recusar', texto: 'a configuração da empresa foi recusada' },
  PROPOSTA_MALFORMADA: { decisao: 'recusar', texto: 'a proposta veio sem algum campo obrigatório ou com valor inválido' },
  EMPRESA_ERRADA: { decisao: 'recusar', texto: 'a proposta é de outra empresa' },
  ACAO_FORA: { decisao: 'recusar', texto: 'essa ação não está liberada nesta empresa' },
  CANAL_FORA: { decisao: 'recusar', texto: 'esse canal não está liberado nesta empresa' },
  SKU_FORA_DA_LISTA: { decisao: 'recusar', texto: 'o SKU não está na lista que o dono liberou' },
  PRECO_ATUAL_DESCONHECIDO: { decisao: 'adiar', texto: 'não sei o preço de hoje do anúncio' },
  VARIACAO_ACIMA: { decisao: 'recusar', texto: 'a mudança passa da variação máxima permitida' },
  NAO_SEI_ANUNCIO: { decisao: 'adiar', texto: 'não sei a situação do anúncio (ativo, automatização, promoção)' },
  ANUNCIO_INATIVO: { decisao: 'recusar', texto: 'o anúncio não está ativo' },
  AUTOMATIZACAO_ML: { decisao: 'recusar', texto: 'o anúncio tem automatização de preço do Mercado Livre ligada' },
  EM_PROMOCAO: { decisao: 'recusar', texto: 'o anúncio está em promoção — mexer no preço derruba ou distorce a oferta' },
  NAO_SEI_HISTORICO: { decisao: 'adiar', texto: 'não sei quando o anúncio mudou pela última vez' },
  INTERVALO: { decisao: 'adiar', texto: 'o anúncio mudou há pouco tempo' },
  NAO_SEI_TETO_DIA: { decisao: 'adiar', texto: 'não sei quantas mudanças já houve hoje' },
  TETO_DIA: { decisao: 'adiar', texto: 'a empresa chegou ao máximo de mudanças do dia' },
  NAO_SEI_ESTOQUE: { decisao: 'adiar', texto: 'não sei o estoque — baixar preço sem saber o estoque não passa' },
  SEM_ESTOQUE: { decisao: 'recusar', texto: 'sem estoque — baixar o preço não vende nada' },
  NAO_SEI_RECEITA: { decisao: 'adiar', texto: 'não sei a receita do mês — no Simples, baixar preço perto do teto não passa às cegas' },
  TETO_RECEITA: { decisao: 'recusar', texto: 'a receita do mês está perto do teto do Simples' },
  MARGEM_DESCONHECIDA: { decisao: 'adiar', texto: 'não dá pra calcular a margem no preço novo' },
  MARGEM_DE_OUTRO_PRECO: { decisao: 'adiar', texto: 'a margem recebida foi calculada pra outro preço' },
  ABAIXO_DO_PISO: { decisao: 'recusar', texto: 'a margem no preço novo fica abaixo do piso' },
  NAO_SEI_ADS: { decisao: 'adiar', texto: 'há piso pós-Ads, mas não sei o custo de Ads por unidade' },
  ABAIXO_DO_PISO_POS_ADS: { decisao: 'recusar', texto: 'a margem depois dos Ads fica abaixo do piso pós-Ads' },
};

const DECISAO_POR_MODO = { sombra: 'sombra', aprovacao: 'aprovar', autonomo: 'executar' };
/* o que conta como "mexeu no anúncio" pro intervalo e pro teto do dia: o que foi feito e o que a sombra fingiu fazer */
const EFEITOS_QUE_CONTAM = ['executada', 'simulada'];

function _n(v) { return (typeof v === 'number' && isFinite(v)) ? v : null; }
const _c = (v) => Math.round(v * 100);
function _canon(id) { try { return require('./empresas').canonico(id) || null; } catch (e) { return null; } }

function _sai(codigo, detalhes) {
  const d = CODIGOS[codigo];
  return { decisao: d.decisao, codigo, motivo: d.texto, detalhes: detalhes || {} };
}

/**
 * Julga UMA proposta. Nunca lança; sempre devolve { decisao, codigo, motivo, detalhes }.
 * proposta: { empresa, sku, canal, anuncio, acao, preco_atual, preco_novo, estrategia?, motivo? }
 * ctx: { config (o retorno de agente-preco-config.carregar), anuncio: { status, automatizado, promocao_ativa },
 *        historico: [ { anuncio, em, efeito } ], acoes_hoje, estoque_saldo, receita_mes, margem, margem_atual, agora }
 */
function avaliar(proposta, ctx) {
  const p = proposta || {}, c = ctx || {};
  const conf = c.config || {};
  if (conf.modo_efetivo === 'desligado' || !DECISAO_POR_MODO[conf.modo_efetivo]) {
    return conf.ok === false ? _sai('CONFIG_INVALIDA', { erros: conf.erros || [] }) : _sai('DESLIGADO', { por: conf.desligado_por || null });
  }
  if (conf.ok !== true || !conf.cfg) return _sai('CONFIG_INVALIDA', { erros: conf.erros || [] });
  const cfg = conf.cfg;

  /* 2 — forma, empresa e lista branca */
  for (const k of ['empresa', 'sku', 'canal', 'anuncio', 'acao']) {
    if (typeof p[k] !== 'string' || !p[k].trim()) return _sai('PROPOSTA_MALFORMADA', { campo: k });
  }
  if (!cfg.empresa || _canon(p.empresa) !== cfg.empresa) return _sai('EMPRESA_ERRADA', { proposta: p.empresa, config: cfg.empresa });
  if (!cfg.acoes.includes(p.acao)) return _sai('ACAO_FORA', { acao: p.acao, liberadas: cfg.acoes });
  if (!cfg.canais.includes(p.canal)) return _sai('CANAL_FORA', { canal: p.canal, liberados: cfg.canais });
  if (!cfg.skus.includes(p.sku.trim())) return _sai('SKU_FORA_DA_LISTA', { sku: p.sku });

  /* 3 — preços e variação */
  const novo = _n(p.preco_novo);
  if (novo == null || novo <= 0 || Math.abs(novo * 100 - Math.round(novo * 100)) > 1e-6) return _sai('PROPOSTA_MALFORMADA', { campo: 'preco_novo', valor: p.preco_novo });
  const atual = _n(p.preco_atual);
  if (atual == null || atual <= 0) return _sai('PRECO_ATUAL_DESCONHECIDO', { valor: p.preco_atual == null ? null : p.preco_atual });
  if (_c(novo) === _c(atual)) return _sai('SEM_MUDANCA', { preco: atual });
  /* 28/12 (Codex A147): compara a diferença em CENTAVOS com o máximo; o arredondado é só pra mostrar (R$ 1.000 → R$ 1.050,01 é 5,001% e aparecia
     e passava como 5%). Na recusa o número sobe pra cima: não diz "5% acima de 5%" */
  const varExata = Math.abs(_c(novo) - _c(atual)) / _c(atual) * 100, variacao = Math.round(varExata * 100) / 100;
  if (Math.abs(_c(novo) - _c(atual)) * 100 > cfg.variacao_max_pct * _c(atual) + 1e-6) return _sai('VARIACAO_ACIMA', { variacao_pct: Math.ceil(varExata * 100 - 1e-9) / 100, maximo_pct: cfg.variacao_max_pct });
  const baixa = _c(novo) < _c(atual);

  /* 4 — o anúncio. Cada campo é sim/não CONHECIDO; o que não veio é "não sei" */
  const an = c.anuncio || {};
  if (typeof an.status !== 'string' || !an.status) return _sai('NAO_SEI_ANUNCIO', { falta: 'status' });
  if (an.status !== 'active') return _sai('ANUNCIO_INATIVO', { status: an.status });
  if (p.canal === 'mercado_livre') {
    if (typeof an.automatizado !== 'boolean') return _sai('NAO_SEI_ANUNCIO', { falta: 'automatizado' });
    if (an.automatizado) return _sai('AUTOMATIZACAO_ML');
  }
  if (typeof an.promocao_ativa !== 'boolean') return _sai('NAO_SEI_ANUNCIO', { falta: 'promocao_ativa' });
  if (an.promocao_ativa) return _sai('EM_PROMOCAO');

  /* 5 — frequência */
  if (!Array.isArray(c.historico)) return _sai('NAO_SEI_HISTORICO');
  const agora = _n(c.agora);
  if (agora == null) return _sai('NAO_SEI_HISTORICO', { falta: 'agora' });
  let ultima = null;
  for (const h of c.historico) {
    if (!h || h.anuncio !== p.anuncio || !EFEITOS_QUE_CONTAM.includes(h.efeito)) continue;
    const t = Date.parse(h.em);
    if (!isFinite(t)) return _sai('NAO_SEI_HISTORICO', { registro_sem_data: true });
    if (ultima == null || t > ultima) ultima = t;
  }
  const janela = cfg.intervalo_min_horas * 3600 * 1000;
  if (ultima != null && agora - ultima < janela) return _sai('INTERVALO', { ultima_em: new Date(ultima).toISOString(), proxima_em: new Date(ultima + janela).toISOString() });
  const hoje = _n(c.acoes_hoje);
  if (hoje == null || hoje < 0) return _sai('NAO_SEI_TETO_DIA');
  if (hoje >= cfg.acoes_max_dia) return _sai('TETO_DIA', { acoes_hoje: hoje, maximo: cfg.acoes_max_dia });

  /* 6 — estoque e teto do Simples (só pesam quando o preço BAIXA) */
  if (baixa) {
    const saldo = _n(c.estoque_saldo);
    if (saldo == null) return _sai('NAO_SEI_ESTOQUE');
    if (saldo <= 0) return _sai('SEM_ESTOQUE', { saldo });
    if (cfg.regime === 'simples' && cfg.teto_receita_mes != null) {
      const rec = _n(c.receita_mes);
      if (rec == null || rec < 0) return _sai('NAO_SEI_RECEITA');
      const limite = cfg.teto_receita_mes * cfg.limiar_teto_pct / 100;
      if (rec >= limite) return _sai('TETO_RECEITA', { receita_mes: rec, limite: Math.round(limite * 100) / 100 });
    }
  }

  /* 7 — a margem no preço novo */
  const m = c.margem;
  if (!m || m.ok !== true) return _sai('MARGEM_DESCONHECIDA', { falta: (m && m.falta) || ['margem'] });
  /* 28/12 (Codex A145): "ok" sem os valores não é margem — comparada com o piso, a falta dava falso e a proposta passava */
  if (_n(m.mc) == null || _n(m.mc_pct) == null) return _sai('MARGEM_DESCONHECIDA', { falta: ['o valor da margem'] });
  if (_n(m.preco) == null || _c(m.preco) !== _c(novo)) return _sai('MARGEM_DE_OUTRO_PRECO', { margem_em: m.preco, proposta: novo });
  const ma = c.margem_atual;
  const atualValida = !!(ma && ma.ok === true && _n(ma.mc) != null && _n(ma.preco) != null && _c(ma.preco) === _c(atual));
  const abaixo = m.mc < cfg.piso_margem_rs || m.mc_pct < cfg.piso_margem_pct;
  const melhora = atualValida && _c(m.mc) > _c(ma.mc);
  if (abaixo && !melhora) return _sai('ABAIXO_DO_PISO', { mc: m.mc, mc_pct: m.mc_pct, piso_rs: cfg.piso_margem_rs, piso_pct: cfg.piso_margem_pct });
  if (cfg.piso_pos_ads_pct != null) {
    if (!m.pos_ads || _n(m.pos_ads.mc) == null || _n(m.pos_ads.mc_pct) == null) return _sai('NAO_SEI_ADS');
    const abaixo2 = m.pos_ads.mc_pct < cfg.piso_pos_ads_pct;
    const melhora2 = atualValida && !!ma.pos_ads && _n(ma.pos_ads.mc) != null && _c(m.pos_ads.mc) > _c(ma.pos_ads.mc);
    if (abaixo2 && !melhora2) return _sai('ABAIXO_DO_PISO_POS_ADS', { mc_pct: m.pos_ads.mc_pct, piso_pct: cfg.piso_pos_ads_pct });
  }

  const ok = _sai('OK', { variacao_pct: variacao, mc: m.mc, mc_pct: m.mc_pct, abaixo_do_piso_mas_melhora: abaixo && melhora });
  ok.decisao = DECISAO_POR_MODO[conf.modo_efetivo];
  return ok;
}

module.exports = { avaliar, CODIGOS, DECISAO_POR_MODO, EFEITOS_QUE_CONTAM };
