'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   ADS — O OTIMIZADOR DA VERBA (13/12/2026). Piloto Girassol Ads (docs/GIRASSOL-ADS-PILOTO.md), etapa 13.

   De onde veio: o `planilha/Motor.gs` do pacote Girassol Ads (as contas de `medir`, o `saldo`, as travas de entrada e os
   perfis dos cinco), trazido pro servidor com a empresa como parâmetro — e consertado nos três defeitos que o ChatGPT e o
   Claude reproduziram no pacote em 13/12:
     1. A ORDEM DECIDIA A VERBA. O `planoBase` andava linha a linha e cada agente gastava o saldo com o primeiro elegível:
        invertendo as 90 linhas, 20 verbas e 19 ações mudavam (o SIM-004 ia de R$ 50 a zero). Aqui: primeiro mede a
        carteira INTEIRA, depois ordena por um critério fixo e só então distribui. Mesma carteira em qualquer ordem = mesma
        resposta (testado com 100 embaralhamentos).
     2. FALTA DE VERBA NOVA PAUSAVA TUDO. Com o saldo zerado, os 90 anúncios viravam PAUSAR — inclusive os lucrativos.
        Aqui o saldo é a verba ADICIONAL (pra aumentar); o orçamento que já está configurado numa campanha lucrativa fica
        (SEM_EXPANSAO). Quem baixa o total é o `teto_dia` do agente, se o dono der um — e baixa do pior pro melhor.
     3. VERBA PARADA ERA PROIBIDA. O pacote gastava o saldo até acabar. Aqui só ganha verba nova quem devolveu, no
        período, pelo menos `retorno_min` reais de folga de margem por real de Ads; o resto fica OCIOSO e é dito.
     E o limite de CONCENTRAÇÃO: nenhum anúncio leva mais que `concentracao_max_pct` da verba nova do agente. Enquanto a
     entrada exigir uma campanha por linha (regra do pacote), limitar o anúncio é limitar a campanha; quando a unidade
     virar o grupo de anúncios (`ad_group_id`), a campanha ganha limite próprio.

   AS AÇÕES (o ChatGPT, 2ª avaliação de 13/12: "Ausência de verba adicional não deverá, isoladamente, ser interpretada como
   necessidade de interromper todas as campanhas rentáveis"):
     MANTER        lucrativa, fica como está;
     SEM_EXPANSAO  lucrativa e merecia mais, mas não há verba nova, bateu na concentração ou tem risco de ruptura — fica
                   com o orçamento de hoje;
     AUMENTAR      ganhou verba nova (AUMENTO_LIMITADO: menos do que o perfil queria — verba ou concentração);
     REDUZIR       o orçamento de hoje passa do que a margem aguenta por dia (ACIMA_DA_FOLGA), ou o teto do agente não
                   comporta o total de hoje (TETO_DO_AGENTE: corta primeiro o que está em revisão — sem evidência —,
                   depois das menos rentáveis pras mais);
     REVISAR       falta dado (amostra pequena, atribuição incoerente) — o otimizador NÃO mexe no dinheiro, pede olho
                   humano. Só o teto do dono corta; aí a ação é REDUZIR/TETO_DO_AGENTE, nunca um REVISAR que esconde o
                   corte (Codex #1301);
     PAUSAR        só com motivo: SEM_FOLGA (o preço não deixa margem pra Ads nenhum), ABAIXO_DO_PISO (a margem do
                   período, com Ads, ficou abaixo do piso), CUSTO_POR_PEDIDO (Ads por pedido pago passou da folga) ou
                   SEM_ESTOQUE;
     EMERGENCIA    o freio do dono: tudo a zero.
   O grupo CONTROLE (o campeonato 6 × 15) nunca é mexido aqui: segue a gestão de sempre.

   O CRITÉRIO DE ORDEM, enquanto o retorno MARGINAL não é medido (a API dá médias; o marginal só se mede variando a verba
   com controle): `retorno` = folga de margem que o período permitiu gastar em Ads ÷ o que se gastou de fato
   (limite_ads_un × pedidos_ads ÷ ads). 2 = gastou metade do que a margem aguentava. Empate: SKU, depois anúncio.
   É conservador de propósito e está escrito como tal (o ChatGPT: "Quando não houver, documentar a incerteza e utilizar
   critérios conservadores").

   O QUE ESTA PEÇA NÃO FAZ: ler o Mercado Livre, gravar nada, mexer em campanha. É conta pura: entra a carteira, sai a
   proposta. A GAIOLA (que confere a proposta contra os limites da empresa, junto com preço e promoção) é outra peça.
   ───────────────────────────────────────────────────────────────────────────── */

const COLUNAS = ['ciclo', 'agente', 'curva', 'sku', 'anuncio', 'familia', 'campanha', 'preco', 'custo_un', 'taxa_pct', 'ia_un',
  'estoque', 'dias_repor', 'dias', 'unidades', 'receita', 'custos', 'ads', 'ia', 'pedidos_ads', 'receita_ads', 'cliques',
  'visitas', 'pedidos', 'base_mc', 'preco_ref', 'orcamento_atual'];
const COLUNAS_LIMITE = ['agente', 'margem_pct', 'piso_reais', 'dia', 'mes', 'usado_dia', 'usado_mes', 'reservado'];
const TEXTOS = ['ciclo', 'agente', 'curva', 'sku', 'anuncio', 'familia', 'campanha'];
const INTEIROS = ['dias', 'dias_repor', 'estoque', 'unidades', 'pedidos_ads', 'cliques', 'visitas', 'pedidos'];

const CONTROLE = 'Controle';
/* os perfis do pacote, como vieram (a estratégia como função-objetivo é etapa seguinte — docs/GIRASSOL-ADS-PILOTO.md) */
const PERFIS = {
  Alfa: { prioridade: 'margem por unidade', fracao: 0.60 },
  Beta: { prioridade: 'vendas adicionais com margem', fracao: 0.85 },
  Gama: { prioridade: 'eficiência de mídia paga', fracao: 0.75 },
  Delta: { prioridade: 'cobertura e reposição', fracao: 0.70 },
  Omega: { prioridade: 'recuperação da curva C', fracao: 0.65 },
};
const AGENTES = Object.keys(PERFIS);
const ACOES = ['MANTER', 'SEM_EXPANSAO', 'AUMENTAR', 'REDUZIR', 'REVISAR', 'PAUSAR', 'EMERGENCIA'];
const PADROES = { retorno_min: 1, concentracao_max_pct: 0.5 };

function _checar(ok, msg) { if (!ok) throw new Error(msg); }
function _cent(x) { return Math.round(x * 100); }
function _dinheiro(x) { return _cent(x) / 100; }
function _abaixo(x) { return Math.floor(x * 100 + 1e-8) / 100; }
function _acima(x) { return Math.ceil(x * 100 - 1e-8) / 100; }
function _div(x, y) { return y > 0 ? x / y : null; }
function _cmp(a, b) { return a < b ? -1 : a > b ? 1 : 0; }

/* ── a entrada: recusada INTEIRA se uma linha não fecha (do pacote; "não sei" nunca vira zero) ── */
function _validarNumero(o, k, local) {
  const v = o[k], msg = local + k + ' ausente ou inválido';
  _checar(Number.isFinite(v) && Math.abs(v) <= 1e10 && (k === 'base_mc' || v >= 0), msg);
  if (INTEIROS.includes(k)) _checar(Number.isInteger(v), msg);
  else if (!k.endsWith('_pct')) _checar(Math.abs(_cent(v) - v * 100) < 0.0002, msg + ' (máx. 2 decimais)');
}
function _validarTexto(o, k, local) {
  const v = o[k];
  _checar(typeof v === 'string' && v.trim() === v && v.length > 0 && v.length <= 90 && !/^[-=@+]/.test(v) && !/[\u0000-\u001F]/.test(v),
    local + k + ' ausente ou inválido');
}

function conferir(linhas, limites) {
  _checar(Array.isArray(linhas) && linhas.length > 0 && linhas.length <= 5000, 'informe a carteira (de 1 a 5000 linhas)');
  _checar(Array.isArray(limites), 'informe os limites dos agentes');
  linhas.forEach((o, i) => {
    const local = 'linha ' + (i + 1) + ' / ';
    _checar(o && typeof o === 'object', local + 'linha vazia');
    for (const k of COLUNAS) (TEXTOS.includes(k) ? _validarTexto : _validarNumero)(o, k, local);
    _checar(AGENTES.includes(o.agente) || o.agente === CONTROLE, local + 'agente desconhecido');
    _checar(['A', 'B', 'C'].includes(o.curva) && o.dias >= 1 && o.dias <= 366 && o.preco > 0 && o.taxa_pct < 1, local + 'curva, dias, preço ou taxa inválidos');
    _checar(o.pedidos <= o.unidades && (o.unidades === 0) === (o.receita === 0) && (o.unidades === 0) === (o.pedidos === 0), local + 'reconciliar receita, unidades e pedidos');
  });
  for (const k of ['sku', 'anuncio', 'familia', 'campanha']) {
    _checar(new Set(linhas.map((x) => x[k])).size === linhas.length, 'duplicidade em ' + k + ' — consolidar ou separar antes de decidir');
  }
  _checar(linhas.every((x) => x.ciclo === linhas[0].ciclo && x.dias === linhas[0].dias), 'ciclos ou janelas misturados');
  const lim = new Map();
  limites.forEach((o, i) => {
    const local = 'limite ' + (i + 1) + ' / ';
    _checar(o && AGENTES.includes(o.agente), local + 'agente desconhecido');
    _checar(!lim.has(o.agente), 'limite duplicado: ' + o.agente);
    for (const k of COLUNAS_LIMITE) if (k !== 'agente') _validarNumero(o, k, local);
    _checar(o.margem_pct >= 0.10 && o.margem_pct < 1 && o.piso_reais >= 0.01, local + 'exigir margem mínima de 10% e piso positivo');
    _checar(o.usado_mes >= o.usado_dia, local + 'gasto do mês menor que o do dia');
    if (o.teto_dia != null) _validarNumero(o, 'teto_dia', local);
    lim.set(o.agente, o);
  });
  for (const x of linhas) if (x.agente !== CONTROLE) _checar(lim.has(x.agente), 'limites ausentes para ' + x.agente);
  return lim;
}

/* a verba NOVA que o agente ainda pode pôr hoje (do pacote: o menor entre dia e mês, menos o reservado), em centavos */
function saldo(l) { return Math.max(0, Math.min(_cent(l.dia) - _cent(l.usado_dia), _cent(l.mes) - _cent(l.usado_mes)) - _cent(l.reservado)); }

/* as contas de um anúncio num preço — as do pacote, sem mudança */
function medir(d, l, p) {
  const mc = (_cent(d.receita) - _cent(d.custos) - _cent(d.ads) - _cent(d.ia)) / 100;
  const antes = p * (1 - d.taxa_pct) - d.custo_un - d.ia_un;
  const teto = _abaixo(antes - Math.max(l.piso_reais, p * l.margem_pct));
  const fixo = d.custo_un + d.ia_un, denom = 1 - d.taxa_pct - l.margem_pct;
  const minimo = denom > 0 ? _acima(Math.max(fixo / denom, (fixo + l.piso_reais) / (1 - d.taxa_pct))) : null;
  const m = {
    mc_reais: mc, mc_pct: _div(mc, d.receita), delta_mc: _dinheiro(mc - d.base_mc),
    roas: _div(d.receita_ads, d.ads), acos: _div(d.ads, d.receita_ads), tacos: _div(d.ads, d.receita),
    cpc: _div(d.ads, d.cliques), conversao: _div(d.pedidos, d.visitas),
    cobertura_dias: _div(d.estoque * d.dias, d.unidades), limite_ads_un: teto, preco_min: minimo,
  };
  /* no máximo 1 unidade de folga por pedido ATRIBUÍDO ao Ads — venda orgânica não financia Ads */
  m.amostra = d.dias >= 7 && d.pedidos_ads >= 3 && d.cliques >= 20;
  m.atribInvalida = d.receita_ads > d.receita || d.pedidos_ads > d.pedidos || ((d.pedidos_ads === 0) !== (d.receita_ads === 0)) ||
    (d.ads > 0 && !d.cliques) || d.pedidos_ads > d.cliques || (d.pedidos > 0 && !d.visitas);
  m.pisoViolado = mc + 1e-8 < Math.max(d.receita * l.margem_pct, l.piso_reais * d.unidades);
  m.limiteDia = _abaixo(Math.max(0, teto) * d.pedidos_ads / d.dias);
  return m;
}

/* a fração do teto diário que o perfil usa — os gatilhos do pacote, como vieram */
function _fracao(x, m) {
  let f = PERFIS[x.agente].fracao;
  if (x.agente === 'Alfa' && x.preco_ref > x.preco) f = 0.50;
  if (x.agente === 'Beta' && m.conversao >= 0.05) f = 0.95;
  if (x.agente === 'Gama' && m.acos !== null && m.acos < 0.08) f = 0.90;
  if (x.agente === 'Delta' && m.cobertura_dias < 2 * x.dias_repor) f = 0.35;
  if (x.agente === 'Omega' && x.curva === 'C') f = 0.90;
  return f;
}

/* a situação de um anúncio ANTES de qualquer dinheiro: elegível pra verba, ou o motivo pelo qual não é */
/* A ORDEM das perguntas importa: primeiro o que não depende da atribuição (estoque, preço × custo, margem do período);
   atribuição incoerente ou amostra pequena = não sei → REVISAR (não mexe no dinheiro); só depois o custo por pedido pago,
   que depende da atribuição estar certa e da amostra ser suficiente. */
function _situacao(x, m) {
  if (!x.estoque) return { classe: 'pausar', codigo: 'SEM_ESTOQUE', motivo: 'sem saldo em estoque' };
  if (m.limite_ads_un <= 0) return { classe: 'pausar', codigo: 'SEM_FOLGA', motivo: 'o preço de hoje não deixa margem pra Ads — rever custo e preço' };
  if (m.pisoViolado) return { classe: 'pausar', codigo: 'ABAIXO_DO_PISO', motivo: 'a margem do período, com Ads, ficou abaixo do piso' };
  if (m.atribInvalida || (x.ads === 0 && x.pedidos_ads > 0)) return { classe: 'revisar', codigo: 'ATRIBUICAO', motivo: 'conciliar atribuição, gasto, cliques, visitas e pedidos' };
  if (!m.amostra) return { classe: 'revisar', codigo: 'AMOSTRA', motivo: x.curva === 'C' ? 'curva C com pouca evidência paga' : 'amostra paga insuficiente (7 dias, 3 pedidos, 20 cliques)' };
  if (x.ads > m.limite_ads_un * x.pedidos_ads + 1e-8) return { classe: 'pausar', codigo: 'CUSTO_POR_PEDIDO', motivo: 'custo de Ads por pedido pago acima da folga de margem' };
  const ruptura = m.cobertura_dias !== null && m.cobertura_dias <= x.dias_repor;
  return { classe: 'elegivel', ruptura, codigo: ruptura ? 'RUPTURA' : 'OK', motivo: ruptura ? 'risco de ruptura: estoque não cobre a reposição — não expande' : '' };
}

/**
 * Planeja a verba de UM ciclo de uma empresa.
 * o: { empresa, linhas (as colunas de COLUNAS), limites (COLUNAS_LIMITE + teto_dia? opcional por agente),
 *      params? { retorno_min, concentracao_max_pct }, emergencia? (o freio: tudo a zero) }
 * Devolve { empresa, ciclo, propostas (ordenadas por SKU), agentes: { [agente]: { saldo, aumentos, ociosa, teto_dia, total } } }.
 * Entrada que não fecha = lança (nada é planejado pela metade).
 */
function planejar(o) {
  const x = o || {};
  _checar(x.empresa, 'informe a empresa');
  const linhas = x.linhas, lim = conferir(linhas, x.limites || []);
  const p = Object.assign({}, PADROES, x.params || {});
  _checar(Number.isFinite(p.retorno_min) && p.retorno_min >= 0, 'retorno_min inválido');
  _checar(Number.isFinite(p.concentracao_max_pct) && p.concentracao_max_pct > 0 && p.concentracao_max_pct <= 1, 'concentracao_max_pct inválido (0 a 1)');

  /* 1. mede a carteira INTEIRA antes de qualquer real */
  const fichas = linhas.map((d) => {
    const base = { linha: d, atual: _cent(d.orcamento_atual) };
    if (d.agente === CONTROLE) return Object.assign(base, { classe: 'controle', codigo: 'CONTROLE', motivo: 'grupo de controle: segue a gestão de sempre' });
    const m = medir(d, lim.get(d.agente), d.preco);
    const s = _situacao(d, m);
    const retorno = s.classe === 'elegivel' ? _div(m.limite_ads_un * d.pedidos_ads, d.ads) : null;
    const quer = s.classe === 'elegivel' ? _cent(_abaixo(m.limiteDia * _fracao(d, m))) : 0;
    return Object.assign(base, s, { m, retorno, quer });
  });
  /* a ordem fixa: melhor retorno primeiro; empate pelo SKU e pelo anúncio — NUNCA pela posição na lista */
  const ordem = (a, b) => ((b.retorno == null ? -Infinity : b.retorno) - (a.retorno == null ? -Infinity : a.retorno)) ||
    _cmp(a.linha.sku, b.linha.sku) || _cmp(a.linha.anuncio, b.linha.anuncio);

  const agentes = {};
  for (const ag of AGENTES) {
    if (!lim.has(ag)) continue;
    const l = lim.get(ag);
    const dele = fichas.filter((f) => f.linha.agente === ag).sort(ordem);
    const novo = x.emergencia ? 0 : saldo(l);
    /* 2. o orçamento de HOJE: a lucrativa fica com ele, até o que a margem aguenta por dia; quem está em revisão não é
          mexida; a que tem motivo pra pausar vai a zero */
    for (const f of dele) {
      if (f.classe === 'elegivel') {
        const aguenta = _cent(f.m.limiteDia);
        f.proposto = Math.min(f.atual, aguenta);
        if (f.proposto < f.atual) f.reduzido = 'folga';
      } else f.proposto = f.classe === 'revisar' ? f.atual : 0;
    }

    /* 3. o teto do total, se o dono deu: baixa das MENOS rentáveis pras mais até caber */
    const teto = l.teto_dia == null ? null : _cent(l.teto_dia);
    if (teto != null) {
      let total = dele.reduce((s, f) => s + f.proposto, 0);
      for (const f of [...dele].reverse()) {
        if (total <= teto) break;
        if (f.classe !== 'elegivel') continue; /* REVISAR não mexe no dinheiro: o teto não corta quem está em revisão */
        const corta = Math.min(f.proposto, total - teto);
        if (corta <= 0) continue;
        f.proposto -= corta; total -= corta;
        f.reduzido = 'teto';
      }
    }

    /* 4. a verba NOVA: só pra quem devolveu ao menos retorno_min, até o que o perfil quer, sem passar da concentração */
    const cap = Math.floor(novo * p.concentracao_max_pct);
    let livre = novo, aumentos = 0;
    let folgaTeto = teto == null ? Infinity : teto - dele.reduce((s, f) => s + f.proposto, 0);
    for (const f of dele) {
      if (f.classe !== 'elegivel' || f.ruptura || f.reduzido || f.retorno == null || f.retorno < p.retorno_min) continue;
      const falta = f.quer - f.proposto;
      if (falta <= 0) continue;
      const da = Math.max(0, Math.min(falta, cap, livre, folgaTeto));
      if (da > 0) { f.proposto += da; livre -= da; aumentos += da; folgaTeto -= da; }
      if (da < falta) f.barrado = true;
    }
    agentes[ag] = {
      /* teto_inviavel: o que sobrou (com as campanhas em REVISAR, que não são cortadas) ainda passa do teto — o dono vê */
      teto_inviavel: teto != null && dele.reduce((s, f) => s + f.proposto, 0) > teto,
      saldo: novo / 100, aumentos: aumentos / 100, ociosa: livre / 100,
      teto_dia: teto == null ? null : teto / 100, total: x.emergencia ? 0 : dele.reduce((s, f) => s + f.proposto, 0) / 100,
    };
  }

  /* 5. a ação de cada um, pela situação e pelo dinheiro */
  const propostas = fichas.map((f) => {
    let acao, codigo = f.codigo, motivo = f.motivo, ads = f.classe === 'controle' ? f.atual : (f.proposto || 0);
    if (f.classe === 'controle') acao = 'MANTER';
    else if (x.emergencia) { acao = 'EMERGENCIA'; ads = 0; codigo = 'FREIO'; motivo = 'parada de emergência do dono'; }
    else if (f.classe === 'pausar') acao = f.atual > 0 ? 'PAUSAR' : 'REVISAR';
    else if (f.classe === 'revisar') {
      if (f.reduzido === 'teto' && ads < f.atual) {
        acao = 'REDUZIR'; codigo = 'TETO_DO_AGENTE';
        motivo = 'o teto diário do agente não comporta o total de hoje — sem evidência (' + f.motivo + '), é cortada antes das rentáveis';
      } else acao = 'REVISAR';
    }
    else if (ads < f.atual && f.reduzido === 'teto') { acao = 'REDUZIR'; codigo = 'TETO_DO_AGENTE'; motivo = 'o teto diário do agente não comporta o total de hoje (corta das menos rentáveis)'; }
    else if (ads < f.atual) { acao = 'REDUZIR'; codigo = 'ACIMA_DA_FOLGA'; motivo = 'o orçamento de hoje passa do que a margem aguenta por dia'; }
    else if (ads > f.atual) {
      acao = 'AUMENTAR'; motivo = PERFIS[f.linha.agente].prioridade + ' — retorno ' + f.retorno.toFixed(2) + ' de folga por real';
      if (f.barrado) { codigo = 'AUMENTO_LIMITADO'; motivo += ' (parou antes do que o perfil queria: acabou a verba nova ou bateu na concentração)'; }
    }
    else if (f.ruptura || f.barrado) {
      acao = 'SEM_EXPANSAO';
      if (!f.ruptura) { codigo = 'SEM_VERBA_NOVA'; motivo = 'merecia mais, mas não há verba nova ou bateu no limite de concentração — fica com o orçamento de hoje'; }
    } else { acao = 'MANTER'; if (!motivo) motivo = f.retorno != null && f.retorno < p.retorno_min ? 'retorno abaixo do mínimo pra verba nova — fica como está' : 'fica como está'; }
    if (acao === 'MANTER' && codigo === 'OK' && f.retorno != null && f.retorno < p.retorno_min) codigo = 'RETORNO_BAIXO';
    return {
      ciclo: f.linha.ciclo, agente: f.linha.agente, sku: f.linha.sku, anuncio: f.linha.anuncio, campanha: f.linha.campanha,
      curva: f.linha.curva, orcamento_atual: f.atual / 100, ads_dia: ads / 100, acao, codigo, motivo,
      retorno: f.retorno == null ? null : Math.round(f.retorno * 10000) / 10000,
      preco_min: f.m ? f.m.preco_min : null, limite_ads_un: f.m ? f.m.limite_ads_un : null,
    };
  }).sort((a, b) => _cmp(a.sku, b.sku) || _cmp(a.anuncio, b.anuncio));

  return { empresa: x.empresa, ciclo: linhas[0].ciclo, params: p, emergencia: !!x.emergencia, propostas, agentes };
}

module.exports = { planejar, medir, saldo, conferir, COLUNAS, COLUNAS_LIMITE, PERFIS, AGENTES, ACOES, CONTROLE, PADROES };
