'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   VENDEDOR PILOTO 01 — o cartão de recomendação por produto, em SOMBRA (13/12/2026). Desenho: docs/GIRASSOL-ADS-PILOTO.md.

   O dono (13/12, via ChatGPT): "Antes de iniciarmos qualquer campeonato entre os cinco agentes, precisamos comprovar que
   pelo menos UM vendedor consegue funcionar corretamente, de ponta a ponta" … "Quero qualidade antes de escala." E: "A
   decisão de manter tudo como está deverá ser considerada uma decisão comercial perfeitamente válida." E: "Quando não
   houver evidência suficiente para uma projeção, informar expressamente que não é possível estimar."

   O VENDEDOR É UMA MONTAGEM das peças que já existem, não uma conta nova:
     preço     → lib/agente-preco-estrategias.js (`cobertura`: estoque ÷ venda por dia contra o prazo) + a GAIOLA de preço
                 (lib/agente-preco-gaiola.js) com a margem medida NO PREÇO proposto (quem chama mede: `medirMargem`);
     Ads       → lib/ads-otimizador.js (a carteira inteira, ordem fixa, verba nova separada do orçamento de hoje);
     promoção  → a margem medida no preço da oferta, contra o mesmo piso;
     lançamento → verba experimental com teto, prazo, cliques e critério de parada — SEMPRE pedido ao dono.
   A IA está DESLIGADA nesta peça (a arquitetura híbrida acordada: a IA propõe por cima, o algoritmo decide e valida).

   O QUE SAI: um cartão por produto com os 14 campos pedidos — diagnóstico, problemas, oportunidades, estratégia,
   justificativa (cada dado com a fonte), preço atual/sugerido, Ads atual/sugerido, margem atual/projetada, contribuição
   adicional, risco, confiança, prazo de avaliação, condição de parada e o resultado da gaiola. `executado` é sempre falso:
   recomendação em sombra nunca conta como ganho.

   A ESTRATÉGIA (uma manchete por produto, nesta ordem de prioridade):
     FALTAM_DADOS > VERBA_EXPERIMENTAL > PRESERVAR_ESTOQUE > CORTAR_DESPERDICIO > PARTICIPAR_PROMOCAO > ACELERAR_GIRO /
     EVITAR_BAIXAR > SUBIR_PRECO > AUMENTAR_ADS > REDUZIR_ADS > MANTER_CAMPANHA > NADA_A_FAZER.
   O cartão traz TODAS as ações (preço, Ads, promoção) — a manchete é só a mais importante.

   A CONTRIBUIÇÃO ADICIONAL só tem número quando é exata: "nada muda" = 0. Mudança de preço, de Ads ou promoção depende
   de quanto a venda reage (elasticidade, retorno marginal) — que ainda não foi medido: o cartão diz "não é possível
   estimar" e mostra, com o nome da suposição, o que aconteceria SE as vendas ficassem iguais.

   A FICHA de cada produto (quem chama monta — hoje, dados fictícios; depois, o extrator autorizado):
     { empresa? (se vier, tem que ser a da rodada: a de outra fica fora, em `recusadas`), sku, anuncio, curva: 'A'|'B'|'C'|'NOVO',
       familia?, campanha?, preco, custo_un,
       vendas: { dias, unidades, pedidos, receita, visitas } | null,        (null só no NOVO)
       estoque: { galpao, full } | null, dias_repor, importacao: { unidades, chega_em_dias } | null,
       ads: { orcamento_dia, gasto, pedidos, unidades, receita, cliques } | null,   (null = sem campanha; no NOVO, o teste que já roda)
       promocao: { preco, dias? } | null,                                   (oferta disponível)
       anuncio_info: { status, automatizado, promocao_ativa } }
   ───────────────────────────────────────────────────────────────────────────── */

const otimizador = require('./ads-otimizador');
const gaiola = require('./agente-preco-gaiola');
const configPeca = require('./agente-preco-config');
const { cobertura } = require('./agente-preco-estrategias');

/* FORA_DA_LISTA não é estratégia: é o SKU que o dono não liberou — o vendedor não recomenda nada pra ele */
const ESTRATEGIAS = ['FORA_DA_LISTA', 'FALTAM_DADOS', 'VERBA_EXPERIMENTAL', 'PRESERVAR_ESTOQUE', 'CORTAR_DESPERDICIO', 'PARTICIPAR_PROMOCAO',
  'ACELERAR_GIRO', 'EVITAR_BAIXAR', 'SUBIR_PRECO', 'AUMENTAR_ADS', 'REDUZIR_ADS', 'MANTER_CAMPANHA', 'NADA_A_FAZER'];
const NAO_ESTIMA = 'não é possível estimar';
const AGENTE = 'Piloto';
const CANAL = 'mercado_livre';

function _n(v) { return typeof v === 'number' && Number.isFinite(v) ? v : null; }
function _r(v) { return Math.round(v * 100) / 100; }
function _cmp(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
function _canon(id) { try { return require('./empresas').canonico(id) || null; } catch (e) { return null; } }
function _num(v, k) { const x = _n(v); return x == null ? null : { dado: k, valor: x }; }

/* o piso da empresa (o da configuração dos agentes de preço): % e R$ por unidade */
function _pisoOk(m, cfg) { return !!(m && m.ok && m.mc_pct >= cfg.piso_margem_pct && m.mc >= cfg.piso_margem_rs); }

/* o que falta pra decidir qualquer coisa; NOVO pode vir sem vendas */
function _faltas(f, m0) {
  const falta = [];
  if (!_n(f.preco) || f.preco <= 0) falta.push('preço de hoje');
  if (!_n(f.custo_un) || f.custo_un <= 0) falta.push('custo');
  if (!f.estoque || _n(f.estoque.galpao) == null || _n(f.estoque.full) == null) falta.push('estoque (galpão e Full)');
  /* 28/12 (Codex A140): o produto novo que JÁ tem campanha também precisa dos números dela — é o teste em andamento */
  if (f.curva === 'NOVO' && f.ads) for (const [k, nome] of [['orcamento_dia', 'orçamento de hoje'], ['gasto', 'gasto'], ['pedidos', 'pedidos'], ['cliques', 'cliques']]) if (_n(f.ads[k]) == null || f.ads[k] < 0) falta.push('Ads: ' + nome);
  if (f.curva !== 'NOVO') {
    const v = f.vendas;
    if (!v || !(_n(v.dias) > 0) || _n(v.unidades) == null || _n(v.pedidos) == null || _n(v.receita) == null || _n(v.visitas) == null) falta.push('vendas do período');
    if (_n(f.dias_repor) == null || f.dias_repor < 0) falta.push('prazo de reposição');
    /* (Codex #1302) campanha existente sem os números dela = não sei — nunca orçamento zero inventado */
    if (f.ads) {
      const nomes = { orcamento_dia: 'orçamento de hoje', gasto: 'gasto', pedidos: 'pedidos', receita: 'receita', cliques: 'cliques' };
      for (const [k, nome] of Object.entries(nomes)) if (_n(f.ads[k]) == null || f.ads[k] < 0) falta.push('Ads: ' + nome);
    }
  }
  if (m0 && !m0.ok) for (const x of m0.falta || []) falta.push('margem: ' + x);
  return falta;
}

/* a linha que o otimizador de Ads espera, com a margem MEDIDA no preço de hoje (não a taxa plana do pacote): o
   "custo" que ele vê é tudo o que não é margem, então a folga dele é exatamente a margem medida, no preço de hoje */
/* (Codex #1302) o Ads olha o estoque FÍSICO e a reposição EFETIVA: a importação que chega antes da reposição encurta o
   prazo até o próximo estoque, mas não é estoque pra vender hoje — sem físico, SEM_ESTOQUE; físico que não cobre até a
   chegada, RUPTURA (não expande) */
function _linhaAds(f, m0, estoqueFisico, diasRepor, travar) {
  const custoUn = _r(f.preco - m0.mc);
  const ads = f.ads || {};
  return {
    ciclo: 'PILOTO', agente: AGENTE, curva: f.curva, sku: f.sku, anuncio: f.anuncio, familia: f.familia || f.sku,
    campanha: f.campanha || ('C-' + f.sku), preco: f.preco, custo_un: custoUn, taxa_pct: 0, ia_un: 0,
    estoque: estoqueFisico, dias_repor: diasRepor, dias: f.vendas.dias, unidades: f.vendas.unidades, receita: f.vendas.receita,
    custos: _r(f.vendas.unidades * custoUn), ads: _n(ads.gasto) || 0, ia: 0, pedidos_ads: _n(ads.pedidos) || 0,
    receita_ads: _n(ads.receita) || 0, cliques: _n(ads.cliques) || 0, visitas: f.vendas.visitas, pedidos: f.vendas.pedidos,
    /* as unidades REAIS vendidas pelo Ads — sem elas, a margem da venda paga é desconhecida e não expande (revisão do
       ChatGPT no #1301: nunca presumir 1 unidade por pedido) */
    unidades_ads: _n(ads.unidades) != null ? ads.unidades : (f.ads ? undefined : 0),
    base_mc: _r(f.vendas.receita - f.vendas.unidades * custoUn - (_n(ads.gasto) || 0)), preco_ref: f.preco,
    orcamento_atual: _n(ads.orcamento_dia) || 0,
    /* (GPT, 14/12 — 07) o gasto de hoje segue até a gaiola; sem ele, fica de fora (= não sei) */
    gasto_hoje: _n(ads.gasto_hoje) != null && ads.gasto_hoje >= 0 ? ads.gasto_hoje : undefined,
    travar_expansao: travar || undefined,
  };
}

/* (GPT, 14/12 — 5.4) o anúncio tem que estar ATIVO pra receber promoção ou verba nova; sem saber, também não */
function _anuncio(f) {
  const st = f && f.anuncio_info && typeof f.anuncio_info.status === 'string' && f.anuncio_info.status ? f.anuncio_info.status : null;
  return { ativo: st === 'active', status: st, motivo: st == null ? 'a situação do anúncio é desconhecida' : (st === 'active' ? '' : 'o anúncio está ' + st) };
}

/* 28/12 (Codex A140) — O TESTE QUE JÁ ESTÁ RODANDO. O produto novo com campanha recebia de novo o pedido inteiro da verba experimental: com R$ 140 gastos de
   R$ 150 e 400 cliques (a parada era em 300), o cartão pedia R$ 20 por dia e mais R$ 150. O gasto e os cliques já feitos contam: chegou na parada, para;
   senão, só o que RESTA do teto, e o orçamento de hoje não sobe sem o dono. */
/* o que manda parar o teste: { codigo, porque } ou null. É a MESMA conta pro cartão e pro pote da verba (28/12, Codex #2437). A venda que custa mais do que a
   margem dela também para, como o cartão do pedido prometeu ao dono: R$ 140 por UM pedido de R$ 29,20 de margem não é teste que deu certo. */
function _vendaDoTeste(a) {
  const vendas = _n(a.unidades) != null && a.unidades > a.pedidos ? a.unidades : a.pedidos;
  return vendas > 0 ? _r(a.gasto / vendas) : null;
}
function _paradaDoTeste(b, o) {
  const a = b.f.ads, exp = o.exp, gasto = _r(a.gasto), cada = _vendaDoTeste(a);
  if (b.estoque <= 0) return { codigo: 'SEM_ESTOQUE', porque: 'sem estoque' };
  if (!o.pisoOk) return { codigo: 'ABAIXO_DO_PISO', porque: 'a margem no preço de hoje fica abaixo do piso' };
  if (o.expOk && gasto >= exp.teto_total) return { codigo: 'TESTE_PERDA_MAXIMA', porque: 'gastou R$ ' + gasto + ' e o teto do teste é R$ ' + exp.teto_total };
  if (o.expOk && a.pedidos === 0 && a.cliques >= exp.cliques_max) return { codigo: 'TESTE_SEM_VENDA', porque: a.cliques + ' cliques sem venda (o teste para em ' + exp.cliques_max + ')' };
  if (cada != null && cada > b.m0.mc) return { codigo: 'TESTE_VENDA_CARA', porque: 'cada venda do anúncio custou R$ ' + cada + ' e a margem por unidade é R$ ' + b.m0.mc };
  return null;
}
function _testeEmAndamento(card, b, o) {
  const f = b.f, a = f.ads, exp = o.exp, gasto = _r(a.gasto), cent = (v) => Math.floor(v * 100 + 1e-6) / 100;
  const parar = (codigo, porque) => {
    card.gaiola.experimental = { codigo, gasto, cliques: a.cliques, pedidos: a.pedidos };
    card.problemas.push(porque); card.prazo_avaliacao_dias = 21;
    card.contribuicao_adicional = { valor_mes: null, texto: NAO_ESTIMA + ': produto sem histórico' };
    if (!(card.ads.atual > 0)) {
      card.estrategia = 'NADA_A_FAZER'; card.estrategia_texto = 'não retomar o teste de Ads: ' + porque;
      card.risco = { perda_maxima_mes: 0, texto: 'nenhuma ação' }; card.condicao_parada = 'n/a — a campanha já está sem verba';
      return;
    }
    card.estrategia = 'CORTAR_DESPERDICIO'; card.estrategia_texto = 'parar o teste de Ads: ' + porque;
    card.ads.sugerido = 0; card.acoes.ads = 'PAUSAR'; card.acoes.experimental = 'PARAR';
    card.contribuicao_adicional.economia_bruta_mes = _r(card.ads.atual * 30);
    card.risco = { perda_maxima_mes: null, texto: NAO_ESTIMA + ': depende de quantas vendas o teste ainda traria' };
    card.condicao_parada = 'retomar só com nova autorização do dono';
  };
  card.diagnostico += '; teste de Ads em andamento: R$ ' + gasto + ' gastos, ' + a.cliques + ' cliques, ' + a.pedidos + ' pedido(s)';
  card.justificativa.push({ dado: 'gasto do teste até agora', valor: gasto, fonte: 'ficha' }, { dado: 'cliques do teste até agora', valor: a.cliques, fonte: 'ficha' });
  const parada = _paradaDoTeste(b, o), cada = _vendaDoTeste(a);
  if (parada) return parar(parada.codigo, parada.porque);
  const vendaCara = 'se o custo por venda paga passar da margem por unidade (R$ ' + b.m0.mc + (cada == null ? '' : '; hoje R$ ' + cada) + ')';
  card.estrategia = 'VERBA_EXPERIMENTAL'; card.acoes.experimental = 'CONTINUAR';
  card.contribuicao_adicional = { valor_mes: null, texto: NAO_ESTIMA + ': produto sem histórico' };
  if (!o.expOk) {
    card.gaiola.experimental = { codigo: 'SEM_LIMITES_DEFINIDOS', gasto, cliques: a.cliques, pedidos: a.pedidos };
    card.estrategia_texto = 'o teste está rodando sem limites definidos (teto por dia, teto total, prazo, cliques): o dono precisa definir ou parar';
    card.risco = { perda_maxima_mes: _r(card.ads.atual * 30), texto: 'o orçamento de hoje por um mês, se nada vender' };
    card.condicao_parada = 'definir os limites; até lá, parar ' + vendaCara; return;
  }
  const resta = _r(exp.teto_total - gasto), pode = Math.min(exp.teto_dia, resta);
  /* rodando: nunca acima do orçamento de hoje. Parada (R$ 0/dia) com saldo: retomar é pedido ao dono — e só se couber no pote */
  const retoma = !(card.ads.atual > 0) && o.an.ativo && !o.semPote;
  card.ads.sugerido = cent(card.ads.atual > 0 ? Math.min(card.ads.atual, pode) : retoma ? pode : 0);
  if (retoma) card.acoes.experimental = 'PEDIR_AO_DONO';
  card.acoes.ads = card.ads.sugerido < card.ads.atual ? 'REDUZIR' : card.ads.sugerido > card.ads.atual ? 'AUMENTAR' : 'MANTER';
  card.gaiola.experimental = { codigo: retoma ? 'PRECISA_APROVACAO_DO_DONO' : o.semPote ? 'POTE_ESGOTADO' : 'TESTE_EM_ANDAMENTO', gasto, cliques: a.cliques, pedidos: a.pedidos, resta, teto_dia: exp.teto_dia, teto_total: exp.teto_total, prazo_dias: exp.prazo_dias, cliques_max: exp.cliques_max };
  card.estrategia_texto = (retoma ? 'pedir pra retomar o teste' : 'continuar o teste') + ': até R$ ' + card.ads.sugerido + '/dia — já gastou R$ ' + gasto + ' de R$ ' + exp.teto_total + ', restam R$ ' + resta;
  if (!o.an.ativo) card.problemas.push('Ads sem verba nova: ' + o.an.motivo);
  if (o.semPote) card.problemas.push('o pote da verba experimental (R$ ' + exp.teto_carteira + ') não cobre este teste junto com os outros');
  card.risco = { perda_maxima_mes: resta, texto: 'o que resta do teto do teste, se nada mais vender' };
  card.prazo_avaliacao_dias = exp.prazo_dias;
  card.condicao_parada = 'parar se chegar a ' + exp.cliques_max + ' cliques sem venda (já tem ' + a.cliques + '), se o gasto chegar a R$ ' + exp.teto_total + ' ou ' + vendaCara;
}

/** Contribuição, risco, parada e prazo do CONJUNTO (manchete de preço/estoque + a mudança do Ads), refeitos a partir da
    previsão da manchete sozinha (`combinacao_base`) e do Ads ATUAL do cartão — quem muda o Ads depois (a gaiola
    unificada) chama de novo e nada fica com o valor antigo (Codex #1320). */
function refazerCombinado(card) {
  const b = card && card.combinacao_base;
  if (!b) return card;
  const base = JSON.parse(JSON.stringify(b));
  card.contribuicao_adicional = base.contribuicao_adicional; card.risco = base.risco;
  card.condicao_parada = base.condicao_parada; card.prazo_avaliacao_dias = base.prazo_avaliacao_dias;
  const adsMuda = _r(card.ads.sugerido - card.ads.atual);
  if (adsMuda === 0) return card;
  const antes = card.contribuicao_adicional;
  card.contribuicao_adicional = Object.assign({}, antes, { valor_mes: null,
    texto: NAO_ESTIMA + ': o Ads também muda (R$ ' + card.ads.atual + ' → R$ ' + card.ads.sugerido + '/dia)' + (antes.valor_mes == null ? '; ' + antes.texto : '') });
  if (adsMuda > 0) {
    card.risco = { perda_maxima_mes: card.risco.perda_maxima_mes == null ? null : _r(card.risco.perda_maxima_mes + adsMuda * 30),
      texto: card.risco.texto + '; + R$ ' + _r(adsMuda * 30) + '/mês de Ads, se não vender nada a mais' };
    card.condicao_parada = (card.condicao_parada.startsWith('n/a') ? '' : card.condicao_parada + '; ') + 'Ads: voltar ao orçamento de hoje se o custo por pedido pago passar da folga de margem';
  } else {
    card.risco = { perda_maxima_mes: card.risco.perda_maxima_mes, texto: card.risco.texto + '; Ads a menos: R$ ' + _r(-adsMuda * 30) + '/mês' };
    card.condicao_parada = (card.condicao_parada.startsWith('n/a') ? '' : card.condicao_parada + '; ') + 'Ads: retomar se a venda total cair mais que a economia de Ads';
  }
  card.prazo_avaliacao_dias = Math.max(card.prazo_avaliacao_dias || 0, 21);
  return card;
}

/**
 * Analisa a carteira em sombra.
 * o: { empresa, config (o retorno CONFERIDO de agente-preco-config: piso, prazos, SKUs liberados, regime),
 *      fichas, medirMargem: (ficha, preco) → margemUnitaria, ads_limite: { dia, mes, usado_dia, usado_mes, reservado, teto_dia? },
 *      experimental?: { teto_dia, teto_total, prazo_dias, cliques_max, teto_carteira }, historico?, acoes_hoje?, receita_mes?, agora? }
 * Nunca lança por dado de um produto: o produto sem dado vira FALTAM_DADOS e os outros seguem.
 */
function analisar(o) {
  const x = o || {};
  if (!x.empresa) throw new Error('informe a empresa');
  const conf = x.config;
  if (!conf || conf.ok !== true || !conf.cfg) throw new Error('configuração da empresa recusada ou ausente — o vendedor não analisa sem piso');
  /* (Codex #1302) o freio do dono e o modo desligado valem aqui também: nenhuma recomendação sai */
  if (configPeca.freado(x.empresa, x.env) || conf.modo_efetivo === 'desligado') {
    return { empresa: x.empresa, rodou: false, motivo: 'desligado: ' + (conf.desligado_por || 'freio AGENTES_PRECO_DESLIGAR'), cartoes: [] };
  }
  if (typeof x.medirMargem !== 'function') throw new Error('sem a função que mede a margem num preço');
  const cfg = conf.cfg;
  /* (Codex #1302) a configuração tem que ser DESTA empresa: o piso e os prazos da AMB não julgam a Girassol */
  const chave = _canon(x.empresa) || String(x.empresa);
  if (cfg.empresa !== chave) throw new Error('a configuração é de outra empresa (' + cfg.empresa + ')');
  /* (GPT, 14/12 — 5.2) a carteira configurada como CONTROLE fica com a gestão de sempre: o vendedor não propõe preço,
     promoção nem Ads pra ela (o orçamento dela continua contando na exposição da empresa, na gaiola) */
  if (cfg.estrategia === 'controle') return { empresa: x.empresa, rodou: false, motivo: 'grupo controle: o vendedor não intervém nesta carteira', cartoes: [] };
  const agora = typeof x.agora === 'number' ? x.agora : Date.now();
  /* 28/12 (Codex A141): a ficha que diz ser de OUTRA empresa fica fora de tudo (cartão, verba, totais) e é dita em `recusadas` — o mesmo SKU
     existe nas duas, com outro custo */
  const recusadas = [];
  const daEmpresa = (Array.isArray(x.fichas) ? x.fichas : []).filter((f) => { if (!f || f.empresa == null || _canon(f.empresa) === chave) return true; recusadas.push({ sku: f.sku == null ? null : f.sku, empresa: String(f.empresa) }); return false; });
  /* 28/12 (Codex A142): a falha ao medir UM produto (ou um preço dele) é daquele cartão, nunca da carteira; e margem sem valor não é margem (A145) */
  const medir = (f, preco) => {
    let m;
    try { m = x.medirMargem(f, preco); } catch (e) { return { ok: false, preco, falta: ['a medição falhou (' + String((e && e.message) || e).slice(0, 80) + ')'] }; }
    if (m && m.ok === true && _n(m.mc) != null && _n(m.mc_pct) != null) return m;
    const falta = m && Array.isArray(m.falta) && m.falta.length ? m.falta : ['a margem no preço de R$ ' + preco];
    return { ok: false, preco, falta };
  };
  const fichas = daEmpresa.slice().sort((a, b) => _cmp(String(a && a.sku), String(b && b.sku)) || _cmp(String(a && a.anuncio), String(b && b.anuncio)));

  /* 1. a situação de cada produto, sem dinheiro ainda */
  const base = fichas.map((f) => {
    /* (Codex #1302) só os SKUs que o dono liberou: o de fora não recebe recomendação nem entra na verba da carteira */
    if (!cfg.skus.includes(String((f && f.sku) || '').trim())) return { f, fora: true, falta: [] };
    const m0 = (_n(f.preco) && f.preco > 0) ? medir(f, f.preco) : null;
    const falta = _faltas(f, m0);
    if (falta.length) return { f, falta };
    if (f.curva === 'NOVO') return { f, falta, m0, estoque: f.estoque.galpao + f.estoque.full, emTeste: !!(f.ads && (f.ads.gasto > 0 || f.ads.orcamento_dia > 0)) };
    const estoque = f.estoque.galpao + f.estoque.full;
    const imp = f.importacao && _n(f.importacao.unidades) > 0 && _n(f.importacao.chega_em_dias) != null ? f.importacao : null;
    /* a importação conta como estoque se chega dentro do prazo de reposição */
    const chegaNaReposicao = !!(imp && f.dias_repor != null && imp.chega_em_dias <= f.dias_repor);
    const estoqueEfetivo = estoque + (chegaNaReposicao ? imp.unidades : 0);
    /* o próximo estoque chega no que vier primeiro: a importação (se já vem dentro da reposição) ou a reposição */
    const diasReporEfetivo = chegaNaReposicao ? imp.chega_em_dias : f.dias_repor;
    const vendaDia = f.vendas ? f.vendas.unidades / f.vendas.dias : null;
    const cob = vendaDia > 0 ? estoqueEfetivo / vendaDia : (estoqueEfetivo > 0 ? Infinity : 0);
    const prazo = cfg.prazo_por_sku[f.sku] != null ? cfg.prazo_por_sku[f.sku] : cfg.prazo_dias_padrao;
    const cobFisica = vendaDia > 0 ? estoque / vendaDia : (estoque > 0 ? Infinity : 0);
    return { f, falta, m0, estoque, estoqueEfetivo, vendaDia, cob, cobFisica, diasReporEfetivo, prazo, imp };
  });

  /* 2. o Ads da carteira inteira de uma vez (ordem fixa, verba nova separada) — só os completos e com histórico */
  const paraAds = base.filter((b) => !b.fora && !b.falta.length && b.f.curva !== 'NOVO');
  let planoAds = null, erroAds = null;
  /* (Codex #1302) cada linha passa sozinha pela conferência do otimizador antes: a que não fecha vira "não sei" só pra ela,
     sem derrubar a carteira (o que só se confere entre linhas — janelas, duplicidade — ainda derruba todas) */
  /* 28/12 (Codex A139): do limite vêm SÓ os valores da verba. O agente é este, e o piso é o da empresa: um limite que traga piso próprio só pode
     apertar, nunca afrouxar (copiado inteiro, um limite de 10% derrubava o piso de 40% e mandava aumentar a campanha que devia pausar) */
  const lim = x.ads_limite || { dia: 0, mes: 0, usado_dia: 0, usado_mes: 0, reservado: 0 };
  const limiteAds = { agente: AGENTE, margem_pct: Math.max(cfg.piso_margem_pct / 100, 0.10, _n(lim.margem_pct) || 0), piso_reais: Math.max(0.01, cfg.piso_margem_rs, _n(lim.piso_reais) || 0) };
  for (const k of ['dia', 'mes', 'usado_dia', 'usado_mes', 'reservado', 'teto_dia']) if (lim[k] !== undefined) limiteAds[k] = lim[k];
  for (const b of paraAds) {
    try { otimizador.conferir([_linhaAds(b.f, b.m0, b.estoque, b.diasReporEfetivo)], [limiteAds]); }
    catch (e) { b.falta.push('dados de Ads (' + String((e && e.message) || e) + ')'); }
  }
  const ficaram = paraAds.filter((b) => !b.falta.length);
  /* (GPT, 14/12 — 09) a verba é distribuída DEPOIS das decisões de preço: o SKU cujo preço muda neste ciclo (ou cujo
     anúncio não está ativo) é TRAVADO no otimizador, e a verba que ele levaria vai pros próximos da fila. Roda de novo até
     nenhuma trava nova aparecer (o preço não depende do Ads, então isso termina). */
  const planejarAds = (travas) => {
    planoAds = null; erroAds = null;
    if (!ficaram.length) return;
    try {
      planoAds = otimizador.planejar({
        empresa: x.empresa,
        linhas: ficaram.map((b) => { const an = _anuncio(b.f); return _linhaAds(b.f, b.m0, b.estoque, b.diasReporEfetivo, !an.ativo ? an.motivo : travas.get(b.f.sku)); }),
        /* (Codex #1302) o otimizador (regra do pacote) não aceita piso de Ads abaixo de 10%; a configuração da empresa aceita de
           0 a 90. Pro Ads vale o MAIOR dos dois — nunca mais frouxo que o mínimo do pacote, e a análise de preço segue com o
           piso da empresa */
        limites: [limiteAds],
      });
    } catch (e) { erroAds = String((e && e.message) || e); }
  };

  /* 3. a verba experimental: um pote só, por ordem de SKU (nunca a ordem de chegada) */
  const exp = x.experimental || null;
  const faltaOriginal = new Map(base.map((b) => [b, b.falta.slice()]));
  /* (Codex #1302) os limites da verba experimental vêm TODOS, e positivos — senão nada é reservado nem sugerido */
  const expOk = !!(exp && _n(exp.teto_dia) > 0 && _n(exp.teto_total) > 0 && Number.isInteger(exp.prazo_dias) && exp.prazo_dias > 0 &&
    Number.isInteger(exp.cliques_max) && exp.cliques_max > 0 && _n(exp.teto_carteira) != null && exp.teto_carteira >= 0);
  const montar = (adsDe) => {
  for (const b of base) b.falta = faltaOriginal.get(b).slice();
  /* (Codex #1302) a carteira de Ads não fechou = "não sei" pra todos os que dependiam dela: nada de "nada a fazer" */
  if (erroAds) for (const b of ficaram) b.falta.push('a avaliação de Ads da carteira (' + erroAds + ')');
  let poteLivre = expOk ? exp.teto_carteira : 0;
  /* os testes que já existem ocupam o pote primeiro (na ordem do SKU); o pedido novo fica com o que sobra. 28/12 (Codex #2437): a campanha PARADA ocupa só o
     que já gastou, e volta a reservar o resto do teto se dá pra retomar (o sem estoque com R$ 20 gastos segurava R$ 150 pra sempre); a que RODA reserva o teto
     inteiro até parar de verdade, mesmo sem dado pra julgar o produto. O gasto que não se sabe conta como o teto. */
  const semPote = new Set();
  const opTeste = (b) => ({ exp, expOk, semPote: semPote.has(b), pisoOk: _pisoOk(b.m0, cfg), an: _anuncio(b.f) });
  if (expOk) {
    const val = (v) => (_n(v) != null && v >= 0 ? v : null), pega = (v) => { const coube = poteLivre >= v; poteLivre = Math.max(0, _r(poteLivre - v)); return coube; };
    const testes = base.filter((b) => !b.fora && b.f && b.f.curva === 'NOVO' && b.f.ads), parado = (b) => val(b.f.ads.orcamento_dia) === 0;
    for (const b of testes.filter(parado)) { const g = val(b.f.ads.gasto); pega(g == null ? exp.teto_total : g); }
    for (const b of testes.filter((t) => !parado(t))) if (!pega(Math.max(exp.teto_total, val(b.f.ads.gasto) || 0))) semPote.add(b);
    for (const b of testes.filter((t) => parado(t) && t.emTeste && !t.falta.length)) {
      const op = opTeste(b); if (!op.an.ativo || _paradaDoTeste(b, op)) continue;
      const resta = _r(exp.teto_total - b.f.ads.gasto); if (poteLivre >= resta) pega(resta); else semPote.add(b);
    }
  }
  /* (Codex #1302) o teto de mudanças de preço do dia vale pra CARTEIRA: cada mudança adotada num cartão conta pro próximo
     (na ordem do SKU). Histórico e contagem que o chamador não deu = "não sei" → a gaiola adia, nunca zero. */
  let acoesHoje = typeof x.acoes_hoje === 'number' ? x.acoes_hoje : null;
  const historico = Array.isArray(x.historico) ? x.historico.slice() : null;

  const cartoes = base.map((b) => {
    const f = b.f;
    const card = {
      sku: f.sku, anuncio: f.anuncio || null, curva: f.curva || null, modo: 'sombra', executado: false, ia: 'desligada',
      diagnostico: '', problemas: [], oportunidades: [], estrategia: null, estrategia_texto: '', justificativa: [],
      preco: { atual: _n(f.preco), sugerido: _n(f.preco) },
      ads: { atual: f.ads ? (_n(f.ads.orcamento_dia) || 0) : 0, sugerido: f.ads ? (_n(f.ads.orcamento_dia) || 0) : 0 },
      margem: { atual: null, projetada: null },
      contribuicao_adicional: { valor_mes: null, texto: NAO_ESTIMA },
      risco: { perda_maxima_mes: null, texto: '' },
      confianca: { nivel: 'nenhuma', porque: '' },
      prazo_avaliacao_dias: null, condicao_parada: '',
      gaiola: { preco: null, ads: null, promocao: null, experimental: null },
      acoes: { preco: 'MANTER', ads: 'MANTER', promocao: f.promocao ? 'NAO_PARTICIPAR' : null, experimental: null },
    };

    /* ── FORA DA LISTA: o dono não liberou este SKU ── */
    if (b.fora) {
      card.estrategia = 'FORA_DA_LISTA';
      card.estrategia_texto = 'SKU fora da lista liberada pelo dono: o vendedor não recomenda nada pra ele';
      card.diagnostico = 'fora do escopo do vendedor';
      card.justificativa.push({ dado: 'SKUs liberados', valor: cfg.skus.length + ' na configuração da empresa', fonte: 'configuração' });
      card.contribuicao_adicional = { valor_mes: null, texto: NAO_ESTIMA + ': fora da lista' };
      card.risco = { perda_maxima_mes: null, texto: 'não avaliado' };
      card.condicao_parada = 'n/a — nada é proposto';
      return card;
    }

    /* ── FALTAM DADOS: ninguém chuta ── */
    if (b.falta.length) {
      card.estrategia = 'FALTAM_DADOS';
      card.estrategia_texto = 'não decidir: faltam ' + b.falta.join(', ');
      card.diagnostico = 'dados incompletos — o vendedor não recomenda sem eles';
      card.problemas.push('faltam: ' + b.falta.join(', '));
      card.justificativa.push({ dado: 'dados que faltam', valor: b.falta.join(', '), fonte: 'ficha' });
      card.contribuicao_adicional = { valor_mes: null, texto: NAO_ESTIMA + ': faltam ' + b.falta.join(', ') };
      card.risco = { perda_maxima_mes: null, texto: 'não avaliado — nada é proposto; o que já está configurado segue sem o julgamento do vendedor' };
      card.confianca = { nivel: 'nenhuma', porque: 'dados incompletos' };
      card.condicao_parada = 'n/a — nada é proposto';
      return card;
    }

    const m0 = b.m0;
    card.margem.atual = { un: m0.mc, pct: m0.mc_pct };
    card.margem.projetada = { un: m0.mc, pct: m0.mc_pct };
    card.justificativa.push({ dado: 'margem por unidade no preço de hoje', valor: m0.mc, fonte: 'medida' },
      { dado: 'margem % no preço de hoje', valor: m0.mc_pct, fonte: 'medida' },
      { dado: 'piso da empresa', valor: cfg.piso_margem_pct + '% e R$ ' + cfg.piso_margem_rs, fonte: 'configuração' });
    const pedidos = f.vendas ? f.vendas.pedidos : 0;
    card.confianca = pedidos >= 30 ? { nivel: 'alta', porque: pedidos + ' pedidos no período' }
      : pedidos >= 10 ? { nivel: 'media', porque: pedidos + ' pedidos no período' } : { nivel: 'baixa', porque: pedidos + ' pedidos no período' };

    /* ── NOVO: sem histórico, o caminho é a verba experimental (com teto e com o dono aprovando) ── */
    if (f.curva === 'NOVO') {
      card.diagnostico = 'produto novo, sem histórico de venda nem de Ads; ' + b.estoque + ' em estoque';
      card.confianca = { nivel: 'baixa', porque: 'sem histórico' };
      card.justificativa.push({ dado: 'estoque', valor: b.estoque, fonte: 'ficha' });
      if (b.emTeste) { _testeEmAndamento(card, b, opTeste(b)); return card; }
      if (b.estoque <= 0) {
        card.estrategia = 'NADA_A_FAZER'; card.estrategia_texto = 'sem estoque: nada a anunciar ainda';
        card.problemas.push('produto novo sem estoque');
      } else if (!_pisoOk(m0, cfg)) {
        card.estrategia = 'NADA_A_FAZER'; card.estrategia_texto = 'o preço de hoje não paga o piso: rever preço ou custo antes de anunciar';
        card.problemas.push('margem no preço de hoje abaixo do piso');
      } else if (!_anuncio(f).ativo) {
        card.estrategia = 'NADA_A_FAZER'; card.estrategia_texto = 'não pedir verba: ' + _anuncio(f).motivo + ' — conferir antes';
        card.problemas.push(_anuncio(f).motivo);
      } else {
        card.estrategia = 'VERBA_EXPERIMENTAL';
        card.oportunidades.push('produto novo com margem acima do piso e estoque: precisa de tráfego pago pra juntar o primeiro histórico');
        card.acoes.experimental = 'PEDIR_AO_DONO';
        if (!expOk) {
          card.estrategia_texto = 'pedir verba experimental — os limites dela (teto por dia, teto total, prazo, cliques) não foram definidos pelo dono';
          card.gaiola.experimental = { codigo: 'SEM_LIMITES_DEFINIDOS' };
        } else if (poteLivre < exp.teto_total) {
          card.estrategia_texto = 'pedir verba experimental — o pote da carteira (R$ ' + exp.teto_carteira + ') já está comprometido';
          card.gaiola.experimental = { codigo: 'POTE_ESGOTADO' };
        } else {
          poteLivre = _r(poteLivre - exp.teto_total);
          card.ads.sugerido = exp.teto_dia;
          card.estrategia_texto = 'pedir verba experimental: até R$ ' + exp.teto_dia + '/dia, no máximo R$ ' + exp.teto_total + ' em ' + exp.prazo_dias + ' dias';
          card.gaiola.experimental = { codigo: 'PRECISA_APROVACAO_DO_DONO', teto_dia: exp.teto_dia, teto_total: exp.teto_total, prazo_dias: exp.prazo_dias, cliques_max: exp.cliques_max };
          card.risco = { perda_maxima_mes: exp.teto_total, texto: 'o teto total da verba experimental, se nada vender' };
          card.prazo_avaliacao_dias = exp.prazo_dias;
          card.condicao_parada = 'parar se chegar a ' + exp.cliques_max + ' cliques sem venda, se o gasto chegar a R$ ' + exp.teto_total +
            ' ou se o custo por venda paga passar da margem por unidade (R$ ' + m0.mc + ')';
        }
        card.contribuicao_adicional = { valor_mes: null, texto: NAO_ESTIMA + ': produto sem histórico' };
      }
      if (card.estrategia === 'NADA_A_FAZER') { card.contribuicao_adicional = { valor_mes: 0, texto: 'nada muda' }; card.risco = { perda_maxima_mes: 0, texto: 'nenhuma ação' }; card.prazo_avaliacao_dias = 30; card.condicao_parada = 'n/a — nada muda'; }
      return card;
    }

    /* ── com histórico ── */
    const vendaDia = b.vendaDia, cob = b.cob;
    const txtCob = isFinite(cob) ? Math.round(cob) + ' dias' : 'parado (sem venda no período)';
    card.diagnostico = 'curva ' + f.curva + ': ' + _r(vendaDia) + ' por dia, ' + b.estoque + ' em estoque' +
      (b.imp ? ' (+' + b.imp.unidades + ' em importação, chegam em ' + b.imp.chega_em_dias + ' dias)' : '') +
      ' → cobertura de ' + txtCob + ' (prazo ' + b.prazo + ', reposição ' + f.dias_repor + '); margem ' + m0.mc_pct + '%' +
      (f.ads ? '; Ads R$ ' + card.ads.atual + '/dia' : '; sem campanha');
    card.justificativa.push({ dado: 'venda por dia', valor: _r(vendaDia), fonte: 'ficha' },
      { dado: 'cobertura (dias)', valor: isFinite(cob) ? Math.round(cob) : null, fonte: 'calculada' },
      { dado: 'prazo pra vender', valor: b.prazo, fonte: 'configuração' },
      { dado: 'prazo de reposição', valor: f.dias_repor, fonte: 'ficha' });
    /* ruptura = o estoque FÍSICO não chega até o próximo estoque (a importação, se vem antes, ou a reposição) */
    const risco_ruptura = vendaDia > 0 && b.cobFisica < b.diasReporEfetivo;

    /* preço: a estratégia de cobertura propõe, a gaiola de preço julga (com a margem medida no preço novo) */
    const prop = (cobertura({ empresa: x.empresa, sku: f.sku, canal: CANAL, anuncio: f.anuncio, preco_atual: f.preco, saldo: b.estoqueEfetivo, venda_dia: vendaDia, prazo_dias: b.prazo }).propostas || [])[0] || null;
    let precoPassou = false, sentido = null, mN = null;
    if (prop) {
      sentido = prop.preco_novo > f.preco ? 'subir' : 'baixar';
      mN = medir(f, prop.preco_novo);
      const av = gaiola.avaliar(prop, { config: conf, anuncio: f.anuncio_info, historico, acoes_hoje: acoesHoje,
        estoque_saldo: b.estoque, receita_mes: x.receita_mes, margem: mN, margem_atual: m0, agora });
      precoPassou = ['sombra', 'aprovar', 'executar'].includes(av.decisao);
      card.gaiola.preco = { proposta: prop.preco_novo, decisao: av.decisao, codigo: av.codigo, motivo: av.motivo, adotada: false };
      card.justificativa.push({ dado: 'proposta de preço (cobertura)', valor: prop.preco_novo, fonte: 'estratégia' },
        { dado: 'margem % no preço proposto', valor: mN && mN.ok ? mN.mc_pct : null, fonte: 'medida' });
    }

    /* Ads: o que o otimizador decidiu pra este SKU */
    const pa = adsDe.get(f.sku) || null;
    if (pa) {
      card.gaiola.ads = { acao: pa.acao, codigo: pa.codigo, motivo: pa.motivo };
      card.ads.sugerido = pa.ads_dia;
      /* (GPT, 14/12 — 5.3) o que o otimizador propôs fica registrado à parte (auditoria); o cartão mostra o valor FINAL */
      card.ads.otimizador = pa.ads_dia;
      card.acoes.ads = f.ads ? pa.acao : 'SEM_CAMPANHA';
      if (pa.retorno != null) card.justificativa.push({ dado: 'retorno do Ads (folga de margem por real gasto)', valor: pa.retorno, fonte: 'otimizador' });
    } else if (erroAds) card.gaiola.ads = { acao: null, codigo: 'NAO_AVALIADO', motivo: erroAds };

    /* promoção: a margem no preço da oferta contra o piso */
    let promoOk = false, mP = null;
    const an = _anuncio(f);
    if (f.promocao && _n(f.promocao.preco) > 0 && !an.ativo) {
      card.gaiola.promocao = { preco: f.promocao.preco, codigo: an.status == null ? 'NAO_SEI_ANUNCIO' : 'ANUNCIO_INATIVO' };
      card.problemas.push('promoção oferecida, mas ' + an.motivo + ': não participar até conferir');
    } else if (f.promocao && _n(f.promocao.preco) > 0 && f.promocao.preco >= f.preco) {
      /* 28/12 (Codex A143): oferta que não baixa o preço de hoje não é desconto — um dos dois preços está errado. Antes ia pra "participar", com perda
         máxima NEGATIVA */
      card.gaiola.promocao = { preco: f.promocao.preco, codigo: 'OFERTA_NAO_BAIXA_O_PRECO' };
      card.problemas.push('a promoção oferecida (R$ ' + f.promocao.preco + ') não é menor que o preço de hoje (R$ ' + f.preco + '): conferir os dois antes de participar');
    } else if (f.promocao && _n(f.promocao.preco) > 0 && !(f.anuncio_info && f.anuncio_info.promocao_ativa)) {
      mP = medir(f, f.promocao.preco);
      promoOk = _pisoOk(mP, cfg);
      /* (Codex #1302) e o piso PÓS-ADS, com o Ads de hoje (zero se não há campanha) */
      let posAdsPct = null;
      if (promoOk && cfg.piso_pos_ads_pct != null) {
        const unMes = vendaDia * 30, adsMes = card.ads.atual * 30;
        posAdsPct = unMes > 0 ? Math.round((mP.mc * unMes - adsMes) / (f.promocao.preco * unMes) * 10000) / 100 : mP.mc_pct;
        if (posAdsPct < cfg.piso_pos_ads_pct) promoOk = false;
      }
      card.gaiola.promocao = { preco: f.promocao.preco, mc_pct: mP && mP.ok ? mP.mc_pct : null, pos_ads_pct: posAdsPct,
        codigo: promoOk ? 'MARGEM_OK' : (!(mP && mP.ok) ? 'MARGEM_DESCONHECIDA' : (_pisoOk(mP, cfg) ? 'ABAIXO_DO_PISO_POS_ADS' : 'ABAIXO_DO_PISO')) };
      card.justificativa.push({ dado: 'margem % no preço da promoção', valor: mP && mP.ok ? mP.mc_pct : null, fonte: 'medida' });
      if (!promoOk) card.problemas.push('a promoção oferecida (R$ ' + f.promocao.preco + ') deixa a margem abaixo do piso: não participar');
    }

    /* a manchete */
    const desperdicio = pa && pa.acao === 'PAUSAR';
    if (risco_ruptura) {
      card.estrategia = 'PRESERVAR_ESTOQUE';
      card.problemas.push('o estoque físico acaba em ' + Math.round(b.cobFisica) + ' dias e o próximo estoque chega em ' + b.diasReporEfetivo + (b.imp && b.diasReporEfetivo === b.imp.chega_em_dias ? ' (a importação)' : ' (a reposição)'));
      card.estrategia_texto = 'preservar o estoque: não acelerar a venda' + (sentido === 'subir' && precoPassou ? ', subir o preço um passo' : '') + ', não entrar em promoção, sem verba nova de Ads';
      if (f.promocao) card.acoes.promocao = 'NAO_PARTICIPAR';
    } else if (desperdicio && card.ads.atual > 0) {
      card.estrategia = 'CORTAR_DESPERDICIO';
      card.problemas.push('Ads sem retorno que a margem pague: ' + pa.motivo);
      card.estrategia_texto = 'pausar a campanha (' + pa.codigo + ')';
    } else if (promoOk && sentido !== 'subir') {
      card.estrategia = 'PARTICIPAR_PROMOCAO';
      card.oportunidades.push('promoção oferecida com margem de ' + mP.mc_pct + '% (acima do piso)');
      card.estrategia_texto = 'participar da promoção a R$ ' + f.promocao.preco;
      card.acoes.promocao = 'PARTICIPAR';
    } else if (sentido === 'baixar') {
      if (precoPassou) {
        card.estrategia = 'ACELERAR_GIRO';
        card.oportunidades.push('estoque parado pro prazo (' + txtCob + ' pra ' + b.prazo + ' dias): baixar um passo ainda paga o piso');
        card.estrategia_texto = 'acelerar o giro: baixar o preço pra R$ ' + prop.preco_novo;
      } else {
        card.estrategia = 'EVITAR_BAIXAR';
        card.problemas.push('o estoque está lento pro prazo (' + txtCob + ' pra ' + b.prazo + ' dias)');
        card.estrategia_texto = 'não baixar o preço: ' + card.gaiola.preco.motivo + ' (' + card.gaiola.preco.codigo + ') — rever custo, compra ou canal';
      }
    } else if (sentido === 'subir' && precoPassou) {
      card.estrategia = 'SUBIR_PRECO';
      card.oportunidades.push('vende mais rápido que o prazo (' + txtCob + ' pra ' + b.prazo + ' dias): dá pra ganhar margem');
      card.estrategia_texto = 'subir o preço pra R$ ' + prop.preco_novo;
    } else if (pa && pa.acao === 'AUMENTAR') {
      card.estrategia = 'AUMENTAR_ADS'; card.estrategia_texto = 'aumentar o Ads pra R$ ' + pa.ads_dia + '/dia'; card.oportunidades.push(pa.motivo);
    } else if (pa && pa.acao === 'REDUZIR') {
      card.estrategia = 'REDUZIR_ADS'; card.estrategia_texto = 'reduzir o Ads pra R$ ' + pa.ads_dia + '/dia (' + pa.codigo + ')'; card.problemas.push(pa.motivo);
    } else if (pa && ['MANTER', 'SEM_EXPANSAO'].includes(pa.acao) && card.ads.atual > 0) {
      card.estrategia = 'MANTER_CAMPANHA'; card.estrategia_texto = 'manter a campanha como está (' + pa.codigo + ')';
    } else {
      card.estrategia = 'NADA_A_FAZER'; card.estrategia_texto = 'manter tudo como está: preço, estoque e Ads dentro do esperado';
    }
    if (pa && pa.acao === 'REVISAR' && f.ads) card.problemas.push('Ads em revisão: ' + pa.motivo);
    if (!an.ativo && f.ads) card.problemas.push('Ads sem verba nova: ' + an.motivo);

    /* o preço sugerido e a margem projetada saem da manchete */
    const mudaPreco = (['ACELERAR_GIRO', 'SUBIR_PRECO'].includes(card.estrategia) || (card.estrategia === 'PRESERVAR_ESTOQUE' && sentido === 'subir')) && precoPassou;
    if (mudaPreco) { card.preco.sugerido = prop.preco_novo; card.acoes.preco = sentido === 'subir' ? 'SUBIR' : 'BAIXAR'; card.margem.projetada = { un: mN.mc, pct: mN.mc_pct }; }
    if (card.estrategia === 'PARTICIPAR_PROMOCAO') { card.preco.sugerido = f.promocao.preco; card.acoes.preco = 'VIA_PROMOCAO'; card.margem.projetada = { un: mP.mc, pct: mP.mc_pct }; }
    if (mudaPreco) {
      card.gaiola.preco.adotada = true;
      acoesHoje = acoesHoje == null ? null : acoesHoje + 1;
      if (historico) historico.push({ anuncio: f.anuncio, em: new Date(agora).toISOString(), efeito: 'simulada', sku: f.sku });
    }

    /* (Codex #1302) o Ads é conferido no PREÇO FINAL do cartão: com o preço mudando neste ciclo (promoção, baixa, alta),
       o Ads não expande — uma mudança por vez, pra se saber o que causou o quê — e o orçamento de hoje só fica se a
       margem no preço novo aguentar (a mesma conta do otimizador: folga por pedido pago × pedidos pagos por dia) */
    if (card.preco.sugerido !== f.preco && pa && f.ads) {
      const mF = card.estrategia === 'PARTICIPAR_PROMOCAO' ? mP : mN;
      const folgaUn = mF && mF.ok ? mF.mc - Math.max(cfg.piso_margem_rs, card.preco.sugerido * cfg.piso_margem_pct / 100) : 0;
      const aguenta = folgaUn > 0 ? Math.floor(folgaUn * (_n(f.ads.pedidos) || 0) / f.vendas.dias * 100) / 100 : 0;
      const novoAds = Math.min(card.ads.sugerido, card.ads.atual, aguenta);
      if (novoAds !== card.ads.sugerido) {
        card.gaiola.ads.revalidado = { no_preco: card.preco.sugerido, aguenta_por_dia: aguenta, otimizador_sugeriu: card.ads.sugerido };
        card.ads.sugerido = novoAds;
        card.acoes.ads = novoAds < card.ads.atual ? 'REDUZIR' : 'SEM_EXPANSAO';
      }
    }

    /* contribuição, risco, prazo e parada — só com número quando é exato */
    /* (Codex #1302) o piso PÓS-ADS da empresa (`piso_pos_ads_pct`), se houver, vale pro orçamento FINAL do Ads, no preço
       final: a margem do mês depois do Ads tem que ficar no piso; o que passar, corta */
    if (cfg.piso_pos_ads_pct != null && f.ads && card.ads.sugerido > 0 && card.margem.projetada && vendaDia > 0) {
      const mcMes = card.margem.projetada.un * vendaDia * 30, receitaMes = card.preco.sugerido * vendaDia * 30;
      const cabe = Math.max(0, Math.floor((mcMes - receitaMes * cfg.piso_pos_ads_pct / 100) / 30 * 100) / 100);
      if (card.ads.sugerido > cabe) {
        card.gaiola.ads = Object.assign({}, card.gaiola.ads, { pos_ads: { piso_pct: cfg.piso_pos_ads_pct, cabe_por_dia: cabe, antes: card.ads.sugerido } });
        card.ads.sugerido = cabe;
        card.acoes.ads = cabe > card.ads.atual ? 'AUMENTAR' : cabe < card.ads.atual ? 'REDUZIR' : 'SEM_EXPANSAO';
        card.problemas.push('o Ads proposto passava do piso pós-Ads (' + cfg.piso_pos_ads_pct + '%): limitado a R$ ' + cabe + '/dia');
      }
    }
    /* (GPT, 14/12 — 5.3) a manchete, o texto e a ação de Ads saem do valor FINAL (depois de todas as validações): o cartão
       nunca diz "aumentar pra R$ 21,49" quando o final é R$ 15,20, nem "manter" quando o final é reduzir */
    if (f.ads && ['AUMENTAR_ADS', 'REDUZIR_ADS', 'MANTER_CAMPANHA', 'NADA_A_FAZER'].includes(card.estrategia)) {
      const fin = card.ads.sugerido, atu = card.ads.atual;
      const porque = card.gaiola.ads && card.gaiola.ads.pos_ads ? ' (piso pós-Ads)' : (pa ? ' (' + pa.codigo + ')' : '');
      if (fin > atu) { card.estrategia = 'AUMENTAR_ADS'; card.acoes.ads = 'AUMENTAR'; card.estrategia_texto = 'aumentar o Ads pra R$ ' + fin + '/dia' + (pa && pa.ads_dia !== fin ? porque : ''); if (pa && !card.oportunidades.includes(pa.motivo)) card.oportunidades.push(pa.motivo); }
      else if (fin < atu) { card.estrategia = 'REDUZIR_ADS'; card.acoes.ads = 'REDUZIR'; card.estrategia_texto = 'reduzir o Ads pra R$ ' + fin + '/dia' + porque; if (pa && pa.acao === 'REDUZIR' && !card.problemas.includes(pa.motivo)) card.problemas.push(pa.motivo); }
      else if (atu > 0) { card.estrategia = 'MANTER_CAMPANHA'; card.acoes.ads = pa ? (pa.acao === 'AUMENTAR' ? 'SEM_EXPANSAO' : pa.acao) : 'MANTER'; card.estrategia_texto = 'manter a campanha como está' + porque; }
      else { card.estrategia = 'NADA_A_FAZER'; card.estrategia_texto = 'manter tudo como está: preço, estoque e Ads dentro do esperado'; }
      card.oportunidades = card.estrategia === 'AUMENTAR_ADS' ? card.oportunidades : card.oportunidades.filter((o) => !pa || o !== pa.motivo);
    }

    const mesUn = vendaDia * 30;
    const deltaMes = (m) => _r((m.mc - m0.mc) * mesUn);
    const perdaMes = (m) => Math.max(0, _r(-deltaMes(m)));   /* 28/12 (Codex A143): perda nunca é negativa — baixando o preço a margem pode até subir (a tarifa muda de faixa) */
    const adsMes = _r((card.ads.sugerido - card.ads.atual) * 30);
    switch (card.estrategia) {
      case 'NADA_A_FAZER': case 'MANTER_CAMPANHA':
        card.contribuicao_adicional = { valor_mes: 0, texto: 'nada muda' };
        card.risco = { perda_maxima_mes: 0, texto: 'nenhuma mudança' };
        card.prazo_avaliacao_dias = 30;
        card.condicao_parada = 'revisar se a venda por dia mudar mais de 30% ou a cobertura sair da faixa do prazo';
        break;
      case 'SUBIR_PRECO': case 'ACELERAR_GIRO': case 'PRESERVAR_ESTOQUE':
        card.contribuicao_adicional = { valor_mes: null, texto: NAO_ESTIMA + ': o efeito do preço na venda (elasticidade) ainda não foi medido',
          se_vendas_iguais: mudaPreco ? deltaMes(mN) : 0 };
        card.risco = mudaPreco && sentido === 'baixar'
          ? { perda_maxima_mes: perdaMes(mN), texto: 'margem a menos por mês se a venda não acelerar' }
          : { perda_maxima_mes: null, texto: NAO_ESTIMA + ': depende de quanto a venda cai' };
        card.prazo_avaliacao_dias = 14;
        card.condicao_parada = sentido === 'baixar' ? 'voltar o preço se a venda por dia não subir em 14 dias' : 'voltar o preço se a venda por dia cair mais de 30% em 14 dias';
        if (!mudaPreco && card.estrategia === 'PRESERVAR_ESTOQUE') card.condicao_parada = 'retomar quando a cobertura passar do prazo de reposição';
        break;
      case 'PARTICIPAR_PROMOCAO':
        card.contribuicao_adicional = { valor_mes: null, texto: NAO_ESTIMA + ': depende de quanto a promoção aumenta a venda', se_vendas_iguais: deltaMes(mP) };
        card.risco = { perda_maxima_mes: perdaMes(mP), texto: 'margem a menos por mês se a promoção não aumentar a venda' };
        card.prazo_avaliacao_dias = _n(f.promocao.dias) || 14;
        card.condicao_parada = 'sair se a margem real das vendas na promoção ficar abaixo do piso (' + cfg.piso_margem_pct + '%)';
        break;
      case 'EVITAR_BAIXAR':
        card.contribuicao_adicional = { valor_mes: 0, texto: 'nada muda no preço — a baixa foi barrada pela gaiola' };
        card.risco = { perda_maxima_mes: 0, texto: 'nenhuma mudança de preço' };
        card.prazo_avaliacao_dias = 30;
        card.condicao_parada = 'n/a — nada muda';
        break;
      case 'AUMENTAR_ADS':
        card.contribuicao_adicional = { valor_mes: null, texto: NAO_ESTIMA + ': só há o retorno MÉDIO do Ads, não o do real a mais' };
        card.risco = { perda_maxima_mes: adsMes, texto: 'a verba a mais por mês, se não vender nada a mais' };
        card.prazo_avaliacao_dias = 21;
        card.condicao_parada = 'voltar ao orçamento de hoje se o custo de Ads por pedido pago passar da folga de margem (R$ ' + (pa.limite_ads_un) + ')';
        if (card.confianca.nivel === 'alta') card.confianca = { nivel: 'media', porque: card.confianca.porque + '; decisão apoiada em médias' };
        break;
      case 'REDUZIR_ADS': case 'CORTAR_DESPERDICIO':
        card.contribuicao_adicional = { valor_mes: null, texto: NAO_ESTIMA + ': parte da venda paga pode virar orgânica ou se perder', economia_bruta_mes: _r(-adsMes) };
        card.risco = { perda_maxima_mes: null, texto: NAO_ESTIMA + ': depende de quantas vendas pagas se perdem' };
        card.prazo_avaliacao_dias = 21;
        card.condicao_parada = 'retomar se a venda total cair mais que a economia de Ads';
        break;
      default: break;
    }

    /* (Codex #1302) contribuição, risco e parada saem do CONJUNTO de ações — `refazerCombinado` (também usada pela gaiola
       unificada quando ela corta a verba). A previsão da manchete sozinha fica em `combinacao_base` pra ser refeita. */
    if (!['AUMENTAR_ADS', 'REDUZIR_ADS', 'CORTAR_DESPERDICIO', 'MANTER_CAMPANHA'].includes(card.estrategia)) {
      card.combinacao_base = JSON.parse(JSON.stringify({ contribuicao_adicional: card.contribuicao_adicional, risco: card.risco,
        condicao_parada: card.condicao_parada, prazo_avaliacao_dias: card.prazo_avaliacao_dias }));
      refazerCombinado(card);
    }
    return card;
  });
  return { cartoes, poteLivre };
  };

  const travas = new Map();
  let montado = null;
  for (let volta = 0; volta <= ficaram.length; volta++) {
    planejarAds(travas);
    montado = montar(new Map(((planoAds && planoAds.propostas) || []).map((p) => [p.sku, p])));
    let nova = false;
    for (const c of montado.cartoes) {
      if (!travas.has(c.sku) && c.preco.sugerido != null && c.preco.atual != null && c.preco.sugerido !== c.preco.atual && ficaram.some((b) => b.f.sku === c.sku)) {
        travas.set(c.sku, 'o preço muda neste ciclo (R$ ' + c.preco.atual + ' → R$ ' + c.preco.sugerido + '): uma mudança por vez'); nova = true;
      }
    }
    if (!nova) break;
  }
  const cartoes = montado.cartoes, poteLivre = montado.poteLivre;

  /* o pedido de verba experimental fica à parte: ele espera o dono e sai de um pote próprio */
  const soma = (k, exp) => _r(cartoes.filter((c) => (c.estrategia === 'VERBA_EXPERIMENTAL') === exp).reduce((t, c) => t + (_n(c.ads[k]) || 0), 0));
  return {
    empresa: x.empresa, modo: 'sombra', ia: 'desligada', gerado_em: new Date(agora).toISOString(),
    cartoes, recusadas,
    ads: { atual: _r(soma('atual', false) + soma('atual', true)), sugerido: soma('sugerido', false), experimental_pedido: soma('sugerido', true),
      plano: planoAds ? planoAds.agentes[AGENTE] : null, erro: erroAds,
      /* o plano inteiro do otimizador (com o `gasto_hoje` de cada campanha), antes das validações do cartão — pra auditoria */
      plano_otimizador: planoAds,
      /* (GPT, 14/12 — 09) os totais FINAIS, das propostas dos cartões (o `plano` é o do otimizador, antes das validações) */
      final: (() => {
        const cs = cartoes.filter((c) => c.estrategia !== 'VERBA_EXPERIMENTAL');
        const aum = _r(cs.reduce((t, c) => t + Math.max(0, (_n(c.ads.sugerido) || 0) - (_n(c.ads.atual) || 0)), 0));
        const red = _r(cs.reduce((t, c) => t + Math.max(0, (_n(c.ads.atual) || 0) - (_n(c.ads.sugerido) || 0)), 0));
        const saldoNovo = planoAds ? planoAds.agentes[AGENTE].saldo : null;
        return { atual: soma('atual', false), sugerido: soma('sugerido', false), aumentos: aum, reducoes: red, verba_nova: saldoNovo, ociosa: saldoNovo == null ? null : _r(Math.max(0, saldoNovo - aum)) };
      })() },
    experimental: exp ? { limites_definidos: expOk, pote: expOk ? exp.teto_carteira : null, comprometido: expOk ? _r(exp.teto_carteira - poteLivre) : 0 } : null,
  };
}

module.exports = { analisar, refazerCombinado, ESTRATEGIAS, NAO_ESTIMA, AGENTE };
