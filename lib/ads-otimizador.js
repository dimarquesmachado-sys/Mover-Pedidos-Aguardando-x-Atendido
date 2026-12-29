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
     REVISAR       falta dado (amostra pequena, atribuição incoerente, venda paga abaixo do piso, lançamento sem teste
                   autorizado) — o otimizador NÃO mexe no dinheiro, pede olho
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

   A REVISÃO DO CHATGPT NO #1301 (13/12, reproduzida antes de mexer — o roteiro dele, sem mudar uma linha):
     A. MARGEM DA VENDA PAGA. A folga olhava o preço de HOJE e a média do período: dois casos com a mesma margem geral
        (23,75%) e a venda paga deixando −R$ 60 num e +R$ 900 no outro recebiam o MESMO aumento. Agora, com as unidades
        vendidas pelo Ads (`unidades_ads`, a quantidade real — nunca "1 por pedido" presumido), mede-se a margem DIRETA
        ATRIBUÍDA no período (receita do Ads − custo e taxa dessas unidades − o próprio Ads): abaixo do piso → REVISAR
        (rever preço do período, descontos e promoções); sem `unidades_ads` → margem paga DESCONHECIDA → não expande.
        Ela não mede o ganho causal do Ads — só barra a expansão onde a venda paga não se paga.
     B. LANÇAMENTO. Sem venda nenhuma, um custo de IA de R$ 0,10 virava "abaixo do piso" e pausava; o piso do período era
        julgado antes de existir período. Agora "sem histórico" é um estado próprio: margem por unidade inviável no preço de
        hoje → PAUSAR (SEM_FOLGA); sem teste autorizado → não inicia nem expande (REVISAR), e se já gastou sem vender →
        PAUSAR; com teste autorizado (`lancamento`: até quando, teto por dia, perda máxima, cliques) → até o teto, e para
        na perda máxima ou nos cliques sem venda — com amostra pequena ou não.
     C. TOTAIS À VISTA: por agente e na carteira — orçamento de hoje, verba adicional, aumentos, reduções, total proposto e
        o teto absoluto (ou "sem teto total"). O teto total da EMPRESA, a exposição das campanhas mantidas e as reservas
        são da gaiola integrada (outra peça).

   O QUE ESTA PEÇA NÃO FAZ: ler o Mercado Livre, gravar nada, mexer em campanha. É conta pura: entra a carteira, sai a
   proposta. A GAIOLA (que confere a proposta contra os limites da empresa, junto com preço e promoção) é outra peça.
   ───────────────────────────────────────────────────────────────────────────── */

const COLUNAS = ['ciclo', 'agente', 'curva', 'sku', 'anuncio', 'familia', 'campanha', 'preco', 'custo_un', 'taxa_pct', 'ia_un',
  'estoque', 'dias_repor', 'dias', 'unidades', 'receita', 'custos', 'ads', 'ia', 'pedidos_ads', 'receita_ads', 'cliques',
  'visitas', 'pedidos', 'base_mc', 'preco_ref', 'orcamento_atual'];
/* opcionais: `unidades_ads` (unidades vendidas pelo Ads no período — a quantidade real) e `lancamento` (o teste autorizado
   pelo dono pra produto sem histórico: { autorizado_ate: 'AAAA-MM-DD', teto_dia, perda_maxima, cliques_max }).
   (GPT, 14/12) `gasto_hoje`: o que a campanha já gastou hoje — passa intacto pra proposta (a gaiola desconta da exposição
   de hoje); sem ele, a proposta leva `null` = NÃO SEI (nunca zero). `travar_expansao`: o motivo pelo qual o chamador
   proíbe verba nova nesta linha (o preço muda neste ciclo, o anúncio não está ativo…) — a verba vai pros próximos da fila. */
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
  /* o Vendedor Piloto 01 (13/12, o dono via ChatGPT: "concentre o desenvolvimento e a homologação inicial em um único
     vendedor" … "reunindo as habilidades comerciais previstas para os cinco agentes") — lib/vendedor-piloto.js */
  Piloto: { prioridade: 'vendedor piloto (todas as habilidades)', fracao: 0.75 },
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
/* 28/12 (Codex A137): "2026-13-40" tem a forma de uma data e, comparada como texto, valia até o fim do ano — autorizava o teste */
function _diaQueExiste(t) {
  const m = typeof t === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  return !!m && new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).toISOString().slice(0, 10) === t;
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
    if (o.unidades_ads != null) {
      _checar(Number.isInteger(o.unidades_ads) && o.unidades_ads >= o.pedidos_ads && o.unidades_ads <= o.unidades && (o.unidades_ads === 0) === (o.pedidos_ads === 0), local + 'unidades_ads inválido (entre os pedidos do Ads e as unidades do período)');
    }
    if (o.gasto_hoje != null) _checar(typeof o.gasto_hoje === 'number' && Number.isFinite(o.gasto_hoje) && o.gasto_hoje >= 0, local + 'gasto_hoje inválido');
    if (o.travar_expansao != null) _checar(typeof o.travar_expansao === 'string' && o.travar_expansao.trim().length > 0, local + 'travar_expansao: diga o motivo');
    if (o.lancamento != null) {
      const L = o.lancamento;
      _checar(L && typeof L === 'object' && _diaQueExiste(L.autorizado_ate), local + 'lancamento: autorizado_ate (AAAA-MM-DD, um dia que existe)');
      for (const k of ['teto_dia', 'perda_maxima']) _validarNumero(L, k, local + 'lancamento / ');
      _checar(L.perda_maxima > 0 && Number.isInteger(L.cliques_max) && L.cliques_max > 0, local + 'lancamento: perda máxima e cliques máximos');
    }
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

/* 28/12 (Codex A136): o que sobra fora do Ads também tem que ser possível — cada pedido tem pelo menos uma unidade. Com 50 das 60 unidades
   dadas ao Ads em 30 dos 60 pedidos, sobravam 10 unidades pra 30 pedidos: a margem da venda paga saía dessa divisão e a verba subia */
function _sobraImpossivel(d) {
  if (d.unidades_ads == null || d.pedidos_ads > d.pedidos) return false;   /* sem as unidades do Ads não há divisão pra conferir */
  const un = d.unidades - d.unidades_ads, ped = d.pedidos - d.pedidos_ads;
  return un < ped || (ped === 0 && un > 0);
}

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
    (d.ads > 0 && !d.cliques) || d.pedidos_ads > d.cliques || (d.pedidos > 0 && !d.visitas) || _sobraImpossivel(d);
  m.pisoViolado = mc + 1e-8 < Math.max(d.receita * l.margem_pct, l.piso_reais * d.unidades);
  m.limiteDia = _abaixo(Math.max(0, teto) * d.pedidos_ads / d.dias);
  /* a margem DIRETA ATRIBUÍDA da venda paga no período (revisão do ChatGPT, caso A): só com a quantidade real */
  if (d.unidades_ads != null) {
    m.mc_paga = (_cent(d.receita_ads) - _cent(d.unidades_ads * d.custo_un) - _cent(d.receita_ads * d.taxa_pct) - _cent(d.unidades_ads * d.ia_un) - _cent(d.ads)) / 100;
    m.piso_pago = _dinheiro(Math.max(d.receita_ads * l.margem_pct, l.piso_reais * d.unidades_ads));
  } else { m.mc_paga = null; m.piso_pago = null; }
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
/* o produto SEM HISTÓRICO de venda (revisão do ChatGPT, caso B): estado próprio, nunca "abaixo do piso" de um período
   que não existiu */
/* (Codex #1307) o teste autorizado também precisa de atribuição coerente (venda paga sem venda = dado contraditório) e o
   orçamento por dia nunca passa da PERDA QUE AINDA RESTA — senão um dia só estoura o que o dono autorizou perder */
function _lancamento(x, hoje, m) {
  const L = x.lancamento;
  if (L && hoje <= L.autorizado_ate) {
    /* (GPT, 14/12 — 5.1) o teto do teste vale enquanto ele estiver aberto, com ou sem venda orgânica: passar da perda
       autorizada pede nova autorização do dono; e "cliques sem venda" olha só a venda PAGA */
    if (x.ads >= L.perda_maxima) return { classe: 'pausar', codigo: 'TESTE_PERDA_MAXIMA', motivo: 'o teste gastou R$ ' + x.ads + ': chegou na perda máxima autorizada (R$ ' + L.perda_maxima + ') — passar disso pede nova autorização do dono' };
    if (x.pedidos_ads === 0 && x.cliques >= L.cliques_max) return { classe: 'pausar', codigo: 'TESTE_SEM_VENDA', motivo: x.cliques + ' cliques sem venda (o teste para em ' + L.cliques_max + ')' };
    if (m.atribInvalida) return { classe: 'revisar', codigo: 'ATRIBUICAO', motivo: 'conciliar atribuição, gasto, cliques e receita antes de financiar o teste' };
    return { classe: 'lancamento', teste: L, restante: _dinheiro(L.perda_maxima - x.ads), codigo: 'TESTE_AUTORIZADO', motivo: 'teste autorizado até ' + L.autorizado_ate + ': até R$ ' + L.teto_dia + '/dia, perda máxima R$ ' + L.perda_maxima + ', ' + L.cliques_max + ' cliques' };
  }
  if (x.ads > 0) return { classe: 'pausar', codigo: 'LANCAMENTO_GASTO_SEM_TESTE', motivo: 'gastou R$ ' + x.ads + ' sem nenhuma venda e sem teste autorizado' };
  return { classe: 'revisar', codigo: 'LANCAMENTO_SEM_AUTORIZACAO', motivo: 'produto sem histórico: não inicia nem expande mídia sem um teste autorizado pelo dono (até quando, teto por dia, perda máxima, cliques)' + (L ? ' — a autorização venceu em ' + L.autorizado_ate : '') };
}

function _situacao(x, m, hoje) {
  if (!x.estoque) return { classe: 'pausar', codigo: 'SEM_ESTOQUE', motivo: 'sem saldo em estoque' };
  if (m.limite_ads_un <= 0) return { classe: 'pausar', codigo: 'SEM_FOLGA', motivo: 'o preço de hoje não deixa margem pra Ads — rever custo e preço' };
  const semHistorico = x.unidades === 0 && x.pedidos_ads === 0;
  /* (GPT, 14/12 — 5.1) o teste ABERTO manda mesmo com venda orgânica: as paradas dele (perda máxima, cliques sem venda
     paga) valem primeiro e os tetos dele continuam no lugar. (Codex #1318) Mas as outras proteções do produto com
     histórico também valem: o que a regra normal pausa ou manda revisar (piso, atribuição, custo por pedido), fica assim —
     só a amostra pequena não barra (é pra isso que o teste existe); e com risco de ruptura o teste não ganha verba nova. */
  if (x.lancamento && hoje <= x.lancamento.autorizado_ate && !semHistorico) {
    const t = _lancamento(x, hoje, m);
    if (t.classe !== 'lancamento') return t;
    const n = _situacaoComHistorico(x, m);
    if (n.classe === 'elegivel') {
      /* (Codex #1318) toda trava da regra normal vale (ruptura, margem da venda paga desconhecida): o teste fica com o
         orçamento de hoje e não ganha verba nova */
      if (n.ruptura || n.semExpansao) Object.assign(t, { semExpansao: true, ruptura: !!n.ruptura, codigo: n.codigo, motivo: n.motivo });
      return t;
    }
    return n.codigo === 'AMOSTRA' ? t : n;
  }
  if (semHistorico) return _lancamento(x, hoje, m);
  return _situacaoComHistorico(x, m);
}

function _situacaoComHistorico(x, m) {
  if (m.pisoViolado) return { classe: 'pausar', codigo: 'ABAIXO_DO_PISO', motivo: 'a margem do período, com Ads, ficou abaixo do piso' };
  if (m.atribInvalida || (x.ads === 0 && x.pedidos_ads > 0)) return { classe: 'revisar', codigo: 'ATRIBUICAO', motivo: 'conciliar atribuição, gasto, cliques, visitas e pedidos' };
  if (!m.amostra) return { classe: 'revisar', codigo: 'AMOSTRA', motivo: x.curva === 'C' ? 'curva C com pouca evidência paga' : 'amostra paga insuficiente (7 dias, 3 pedidos, 20 cliques)' };
  if (x.ads > m.limite_ads_un * x.pedidos_ads + 1e-8) return { classe: 'pausar', codigo: 'CUSTO_POR_PEDIDO', motivo: 'custo de Ads por pedido pago acima da folga de margem' };
  if (m.mc_paga != null && m.mc_paga < m.piso_pago) {
    return { classe: 'revisar', codigo: 'MARGEM_PAGA_ABAIXO_DO_PISO', motivo: 'a venda paga deixou R$ ' + m.mc_paga + ' depois do Ads no período (piso R$ ' + m.piso_pago + '): rever o preço do período, descontos e promoções antes de pôr mais verba' };
  }
  const ruptura = m.cobertura_dias !== null && m.cobertura_dias <= x.dias_repor;
  if (m.mc_paga == null) return { classe: 'elegivel', ruptura, semExpansao: true, codigo: ruptura ? 'RUPTURA' : 'MARGEM_PAGA_DESCONHECIDA', motivo: ruptura ? 'risco de ruptura: estoque não cobre a reposição — não expande' : 'sem as unidades vendidas pelo Ads não dá pra medir a margem da venda paga — mantém, não expande' };
  return { classe: 'elegivel', ruptura, codigo: ruptura ? 'RUPTURA' : 'OK', motivo: ruptura ? 'risco de ruptura: estoque não cobre a reposição — não expande' : '' };
}

/**
 * Planeja a verba de UM ciclo de uma empresa.
 * o: { empresa, linhas (as colunas de COLUNAS), limites (COLUNAS_LIMITE + teto_dia? opcional por agente),
 *      params? { retorno_min, concentracao_max_pct }, emergencia? (o freio: tudo a zero), agora? (a vigência dos testes) }
 * Devolve { empresa, ciclo, propostas (ordenadas por SKU),
 *           agentes: { [agente]: { orcamento_atual, saldo (= verba adicional), aumentos, reducoes, ociosa, total, teto_dia, sem_teto_total } },
 *           carteira: a soma dos agentes }.
 * Entrada que não fecha = lança (nada é planejado pela metade).
 */
function planejar(o) {
  const x = o || {};
  _checar(x.empresa, 'informe a empresa');
  const linhas = x.linhas, lim = conferir(linhas, x.limites || []);
  const p = Object.assign({}, PADROES, x.params || {});
  const hoje = new Date(typeof x.agora === 'number' ? x.agora : Date.now()).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  _checar(Number.isFinite(p.retorno_min) && p.retorno_min >= 0, 'retorno_min inválido');
  _checar(Number.isFinite(p.concentracao_max_pct) && p.concentracao_max_pct > 0 && p.concentracao_max_pct <= 1, 'concentracao_max_pct inválido (0 a 1)');

  /* 1. mede a carteira INTEIRA antes de qualquer real */
  const fichas = linhas.map((d) => {
    const base = { linha: d, atual: _cent(d.orcamento_atual) };
    if (d.agente === CONTROLE) return Object.assign(base, { classe: 'controle', codigo: 'CONTROLE', motivo: 'grupo de controle: segue a gestão de sempre' });
    const m = medir(d, lim.get(d.agente), d.preco);
    const s = _situacao(d, m, hoje);
    /* (GPT, 14/12 — casos 09 e 5.4) o chamador travou a verba nova desta linha: ela fica com o que tem e a verba segue
       pros próximos da fila (nunca fica presa num aumento que ia ser cancelado depois) */
    if (d.travar_expansao && (s.classe === 'elegivel' || s.classe === 'lancamento')) {
      s.semExpansao = true; s.travada = true;
      if (s.codigo === 'OK' || s.codigo === 'MARGEM_PAGA_DESCONHECIDA' || s.codigo === 'TESTE_AUTORIZADO') { s.codigo = 'EXPANSAO_TRAVADA'; s.motivo = d.travar_expansao; }
    }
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
      } else if (f.classe === 'lancamento') {
        f.proposto = Math.min(f.atual, _cent(f.teste.teto_dia), _cent(f.restante));
        if (f.proposto < f.atual) f.reduzido = 'teste';
      } else f.proposto = f.classe === 'revisar' ? f.atual : 0;
    }

    /* 3. o teto do total, se o dono deu: baixa das MENOS rentáveis pras mais até caber */
    const teto = l.teto_dia == null ? null : _cent(l.teto_dia);
    if (teto != null) {
      let total = dele.reduce((s, f) => s + f.proposto, 0);
      for (const f of [...dele].reverse()) {
        if (total <= teto) break;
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
    /* primeiro os testes AUTORIZADOS pelo dono (compromisso dele), pela ordem do SKU — e com os mesmos limites */
    for (const f of dele.filter((g) => g.classe === 'lancamento' && !g.reduzido && !g.semExpansao).sort((a, b) => _cmp(a.linha.sku, b.linha.sku))) {
      const falta = Math.min(_cent(f.teste.teto_dia), _cent(f.restante)) - f.proposto;
      if (falta <= 0) continue;
      const da = Math.max(0, Math.min(falta, livre, cap, folgaTeto));
      if (da > 0) { f.proposto += da; livre -= da; aumentos += da; folgaTeto -= da; }
      if (da < falta) f.barrado = true;
    }
    for (const f of dele) {
      if (f.classe !== 'elegivel' || f.semExpansao || f.ruptura || f.reduzido || f.retorno == null || f.retorno < p.retorno_min) continue;
      const falta = f.quer - f.proposto;
      if (falta <= 0) continue;
      const da = Math.max(0, Math.min(falta, cap, livre, folgaTeto));
      if (da > 0) { f.proposto += da; livre -= da; aumentos += da; folgaTeto -= da; }
      if (da < falta) f.barrado = true;
    }
    const total = x.emergencia ? 0 : dele.reduce((s, f) => s + f.proposto, 0);
    const atualTotal = dele.reduce((s, f) => s + f.atual, 0);
    const reducoes = x.emergencia ? atualTotal : dele.reduce((s, f) => s + Math.max(0, f.atual - f.proposto), 0);
    agentes[ag] = {
      orcamento_atual: atualTotal / 100, saldo: novo / 100, aumentos: x.emergencia ? 0 : aumentos / 100, reducoes: reducoes / 100,
      ociosa: livre / 100, total: total / 100, teto_dia: teto == null ? null : teto / 100, sem_teto_total: teto == null,
    };
  }

  /* 5. a ação de cada um, pela situação e pelo dinheiro */
  const propostas = fichas.map((f) => {
    let acao, codigo = f.codigo, motivo = f.motivo, ads = f.classe === 'controle' ? f.atual : (f.proposto || 0);
    if (f.classe === 'controle') acao = 'MANTER';
    else if (x.emergencia) { acao = 'EMERGENCIA'; ads = 0; codigo = 'FREIO'; motivo = 'parada de emergência do dono'; }
    else if (f.classe === 'pausar') acao = f.atual > 0 ? 'PAUSAR' : 'REVISAR';
    else if (f.classe === 'lancamento') {
      if (ads < f.atual) { acao = 'REDUZIR'; codigo = f.reduzido === 'teto' ? 'TETO_DO_AGENTE' : 'TETO_DO_TESTE'; motivo = f.reduzido === 'teto' ? 'o teto diário do agente não comporta o total de hoje' : (f.restante < Math.min(f.teste.teto_dia, f.atual) ? 'só restam R$ ' + f.restante + ' da perda máxima do teste (R$ ' + f.teste.perda_maxima + ')' : 'o orçamento de hoje passa do teto do teste autorizado (R$ ' + f.teste.teto_dia + '/dia)'); }
      else if (ads > f.atual) { acao = 'AUMENTAR'; if (f.barrado) { codigo = 'TESTE_LIMITADO'; motivo += ' — parou antes do teto do teste (verba adicional ou concentração)'; } }
      else acao = (f.barrado || f.semExpansao) ? 'SEM_EXPANSAO' : 'MANTER';
    }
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
    else if (f.semExpansao) acao = 'SEM_EXPANSAO';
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
      /* (GPT, 14/12 — caso 07) o gasto de hoje segue pra gaiola; desconhecido = null, nunca zero */
      gasto_hoje: typeof f.linha.gasto_hoje === 'number' ? f.linha.gasto_hoje : null,
    };
  }).sort((a, b) => _cmp(a.sku, b.sku) || _cmp(a.anuncio, b.anuncio));

  const carteira = {};
  for (const k of ['orcamento_atual', 'saldo', 'aumentos', 'reducoes', 'ociosa', 'total']) {
    carteira[k] = Math.round(Object.values(agentes).reduce((t, a) => t + a[k] * 100, 0)) / 100;
  }
  carteira.sem_teto_total = Object.keys(agentes).filter((ag) => agentes[ag].sem_teto_total).sort();
  return { empresa: x.empresa, ciclo: linhas[0].ciclo, params: p, emergencia: !!x.emergencia, propostas, agentes, carteira };
}

module.exports = { planejar, medir, saldo, conferir, COLUNAS, COLUNAS_LIMITE, PERFIS, AGENTES, ACOES, CONTROLE, PADROES };
