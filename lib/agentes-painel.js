'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/agentes-painel.js — O QUE O PAINEL DOS AGENTES VENDEDORES MOSTRA (25/12/2026). Todas as empresas.

   O dono: "volta o foco mais pros agentes vendedores … ve se todas rotas tão certas, se tem painel, como estamos … Que comece a ficar já
   mais visível, onde cada um mexe, como, relatório, etc página". As peças existiam (Ads, promoções, preço, vendedor, gaiolas), sem tela.

   SÓ LEITURA DO DISCO: monta a página com as fotos que a madrugada já guarda. Abrir a tela não chama o Mercado Livre, a Shopee nem o
   Bling, não grava e não liga agente nenhum. Quem é cada agente está em `AGENTES`; o estado de cada um sai do dado (a última foto, a
   configuração, a chave da IA), não de texto fixo. `montado: false` = a peça existe e nenhuma rotina a chama: quem ligar muda aqui.

   NÃO SEI ≠ ZERO: dia sem foto é contado (`dias_lidos` de `dias`), métrica que o ML não mandou em alguma campanha deixa o total dela
   nulo, e comparação com o período anterior só existe quando os dois têm todos os dias. A venda atribuída ao Ads é a que o ML dizia no
   dia da leitura (2 dias depois): ele segue atribuindo por 14 dias, então os dias recentes ainda sobem. O retorno do
   Ads é sobre a venda, não sobre o lucro; a margem de cada anúncio (sem o Ads) é de lib/ml-anuncios-margem.
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path');
const POR_ANUNCIO = require('./ads-por-anuncio'), COLETA = require('./ads-coleta'), LEITURA = require('./ads-leitura'), PROMO = require('./ml-promocoes-leitura');
const CFG = require('./agente-preco-config'), DIARIO = require('./agente-preco-diario'), VDIARIO = require('./vendedor-diario'), IA = require('./vendedor-ia');
const FOTOS_ANUNCIOS = require('./checkout/anuncios-ml'), MARGEM = require('./ml-anuncios-margem'), SIMULACAO = require('./vendedor-simulacao');

const PERIODOS = [7, 30, 90, 180], NOMEADOS = ['hoje', 'ontem', '3dias', 'ano'], MAX_DIAS = 400, MAX_CONVITES = 40, MAX_DECISOES = 60, ATRASO_DIAS = 3;
const GASTO_SEM_VENDA = 20;      /* R$ no período: abaixo disso, sem venda ainda é amostra pequena */
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const diaSP = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const mais = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const r2 = (v) => Math.round(v * 100) / 100;
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const div = (a, b, casas) => (a == null || !(b > 0) ? null : Math.round(a / b * casas) / casas);

/* 25/12 — O PERÍODO (o dono: "Cria também, hoje, ontem, 3 dias, e período q queira selecionar, 6 meses, ano"). o: { dias } | { per } | { de, ate }.
   7, 30, 90 e 180 dias: só dias fechados (o Ads do ML até anteontem, a Shopee até ontem). Os nomeados e o escolhido: os dias ditos, até hoje.
   → { chave, dias, ads: [de, ate], shopee: [de, ate], parcial (pega hoje ou ontem) } | null (não existe) */
function janela(o, hoje) {
  const conta = (de, ate) => Math.round((Date.parse(ate + 'T12:00:00Z') - Date.parse(de + 'T12:00:00Z')) / 864e5) + 1, real = (d) => DIA.test(d) && !Number.isNaN(Date.parse(d + 'T12:00:00Z')) && mais(d, 0) === d;
  if (o.de == null && o.ate == null && o.per == null) { const n = o.dias == null ? 30 : o.dias; return PERIODOS.includes(n) ? { chave: String(n), dias: n, ads: [mais(hoje, -1 - n), mais(hoje, -2)], shopee: [mais(hoje, -n), mais(hoje, -1)], parcial: false } : null; }
  let de = o.de, ate = o.ate;
  if (o.per != null) { if (!NOMEADOS.includes(o.per) || de != null || ate != null) return null; [de, ate] = { hoje: [hoje, hoje], ontem: [mais(hoje, -1), mais(hoje, -1)], '3dias': [mais(hoje, -2), hoje], ano: [hoje.slice(0, 4) + '-01-01', hoje] }[o.per]; }
  if (!real(de) || !real(ate) || de > ate || ate > hoje) return null;
  const n = conta(de, ate); return n > MAX_DIAS ? null : { chave: o.per || de + '_' + ate, dias: n, ads: [de, ate], shopee: [de, ate], parcial: ate >= mais(hoje, -1) };
}

function lerJson(arq) { try { return JSON.parse(fs.readFileSync(arq, 'utf8')); } catch (e) { return null; } }
function nomes(dir) { try { return fs.readdirSync(dir); } catch (e) { return []; } }
/* a tentativa mais recente (pelo início, em TODAS: o dia relido pode ser antigo — Codex #1806) de uma pasta de fotos */
function ultimaTentativa(dir) {
  return nomes(dir).filter((f) => /^\d{4}-\d{2}-\d{2}\.tentativa\.json$/.test(f)).map((f) => lerJson(path.join(dir, f)))
    .filter((t) => t && typeof t.inicio === 'string').sort((a, b) => (a.inicio < b.inicio ? -1 : 1)).pop() || null;
}
const diasDasFotos = (dir) => nomes(dir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).map((f) => f.slice(0, 10)).sort();

/* ── Ads do Mercado Livre ── */
const METRICAS = { gasto: 'cost', vendas: 'total_amount', cliques: 'clicks', vistas: 'prints', unidades: 'units_quantity' };
const zero = () => ({ gasto: 0, vendas: 0, cliques: 0, vistas: 0, unidades: 0 });
/* soma que não esconde buraco: um valor ausente deixa o total daquela métrica nulo */
function juntar(t, m) { for (const [k, api] of Object.entries(METRICAS)) { const v = num(m && m[api]); t[k] = t[k] == null || v == null ? null : t[k] + v; } }
function fechar(t) {
  const o = { gasto: t.gasto == null ? null : r2(t.gasto), vendas: t.vendas == null ? null : r2(t.vendas), cliques: t.cliques, vistas: t.vistas, unidades: t.unidades };
  o.retorno = t.vendas == null ? null : div(t.vendas, t.gasto, 100);          /* R$ vendidos por R$ 1 de anúncio (ROAS) */
  o.custo_pct = t.gasto == null ? null : div(t.gasto * 100, t.vendas, 100);   /* do que o anúncio vendeu, quanto foi anúncio (ACOS) */
  o.por_clique = t.gasto == null ? null : div(t.gasto, t.cliques, 100);
  return o;
}
function adsDoPeriodo(dir, de, ate, parciais) {
  const total = zero(), porDia = [], campanhas = new Map(), P = parciais || {}, fotos = new Set(diasDasFotos(dir)); let lidos = 0, parcial = null;
  for (const d of [...new Set([...fotos, ...Object.keys(P)])].sort()) {
    if (d < de || d > ate) continue;
    const f = fotos.has(d) ? lerJson(path.join(dir, d + '.json')) : P[d];   /* (a foto fechada vence o parcial) */
    if (!f || !Array.isArray(f.campanhas)) continue;
    lidos++; if (!fotos.has(d) && !(parcial > f.lido_em)) parcial = f.lido_em;
    const doDia = zero();
    for (const c of f.campanhas) {
      if (!c || c.campanha == null) continue;
      juntar(total, c.metricas); juntar(doDia, c.metricas);
      const k = String(c.campanha), g = campanhas.get(k) || { t: zero(), dias: 0 };
      juntar(g.t, c.metricas); g.dias++;
      /* nome, situação, orçamento e alvo: os da foto mais nova */
      Object.assign(g, { nome: c.nome || g.nome || null, situacao: c.status || null, orcamento_dia: num(c.orcamento_dia), alvo: num(c.roas_alvo), visto: d });
      campanhas.set(k, g);
    }
    const x = fechar(doDia); porDia.push({ dia: d, gasto: x.gasto, vendas: x.vendas });
  }
  return { lidos, parcial, total: lidos ? fechar(total) : null, porDia, campanhas };
}
/* a situação de uma campanha, pela régua escrita na tela */
function saude(c) {
  if (c.gasto == null || c.vendas == null) return { nivel: 'sem_dado', texto: 'o ML não mandou todos os números' };
  if (c.gasto === 0) return { nivel: 'parada', texto: 'não gastou no período' };
  if (c.vendas === 0) return c.gasto >= GASTO_SEM_VENDA ? { nivel: 'ruim', texto: 'gastou e não vendeu' } : { nivel: 'cedo', texto: 'sem venda, gasto ainda pequeno' };
  if (c.retorno < 1) return { nivel: 'ruim', texto: 'gasta mais do que vende' };
  if (c.alvo > 0 && c.retorno < c.alvo) return { nivel: 'atencao', texto: 'abaixo do alvo dela' };
  return { nivel: 'bom', texto: c.alvo > 0 ? 'acima do alvo dela' : 'vende mais do que gasta' };
}
function adsML(o, j, hoje, agora) {
  const dir = path.join(o.CACHE_DIR, COLETA.PASTA), autorizada = LEITURA.leituraRealAutorizada(o.empresa);
  const fotos = diasDasFotos(dir), [de, ate] = j.ads, dias = j.dias;   /* a foto é do D-2 (lib/ads-coleta); hoje e ontem, o parcial guardado, só no período que os pega */
  const guardados = j.parcial ? COLETA.lerParciaisGuardados(o.CACHE_DIR) : {}, a = adsDoPeriodo(dir, de, ate, Object.fromEntries(Object.entries(guardados).filter(([d]) => d >= mais(hoje, -1)))), b = adsDoPeriodo(dir, mais(de, -dias), mais(de, -1));
  const campanhas = Array.from(a.campanhas, ([id, g]) => { const c = Object.assign({ id, nome: g.nome, situacao: g.situacao, orcamento_dia: g.orcamento_dia, alvo: g.alvo, dias: g.dias, visto: g.visto }, fechar(g.t)); c.saude = saude(c); return c; })
    .sort((x, y) => (y.gasto || 0) - (x.gasto || 0) || (x.id < y.id ? -1 : 1));
  return { autorizada, de, ate, dias, dias_lidos: a.lidos, parcial_em: a.parcial, faltam: autorizada ? COLETA.diasQueFaltam(o.CACHE_DIR, agora).filter((d) => d >= de && d <= ate).length : 0, lendo: COLETA.completando(o.CACHE_DIR), parou: COLETA.recusa(o.CACHE_DIR), primeiro_legivel: mais(hoje, -90), total: a.total, anterior: a.lidos === dias && !a.parcial && b.lidos === dias ? b.total : null, por_dia: a.porDia, campanhas,
    primeira_foto: fotos[0] || null, ultima_foto: fotos[fotos.length - 1] || null, tentativa: ultimaTentativa(dir) };
}

/* ── Ads da Shopee: o arquivo da coleta diária, na régua do painel dela (lib/shopee-ads) ── */
function adsShopee(o, j) {
  const arq = o.readJson(path.join(o.CACHE_DIR, '_shopee_ads.json'), null);
  if (!arq || !arq.dias || !Object.keys(arq.dias).length) return null;
  const [de, ate] = j.shopee, dias = j.dias;
  const r = require('./shopee-ads').resumoAds({ path, CACHE_DIR: o.CACHE_DIR, readJson: o.readJson }, de, ate);
  return { de, ate, dias, dias_lidos: r.dias, total: r.dias ? { gasto: r.gasto, vendas: r.vendas, cliques: r.cliques, vistas: r.impressoes, pedidos: r.pedidos, retorno: r.roas, custo_pct: r.acos, por_clique: div(r.gasto, r.cliques, 100) } : null };
}

/* ── promoções do Mercado Livre: a última foto ── */
const TIPOS = { DEAL: 'Campanha do ML', SMART: 'Campanha com parte do ML', SMART_LIGHTNING: 'Relâmpago com parte do ML', LIGHTNING: 'Oferta relâmpago', DOD: 'Oferta do dia', MARKETPLACE_CAMPAIGN: 'Campanha com parte do ML',
  SELLER_CAMPAIGN: 'Campanha da loja', PRICE_DISCOUNT: 'Desconto da loja', VOLUME: 'Desconto por quantidade', PRE_NEGOTIATED: 'Combinada com o ML', PRICE_MATCHING: 'Preço igualado', UNHEALTHY_STOCK: 'Estoque parado no Full', SELLER_COUPON_CAMPAIGN: 'Cupom da loja' };
function promocoes(o, hoje) {
  const dir = path.join(o.CACHE_DIR, PROMO.PASTA), fotos = diasDasFotos(dir), ultima = fotos[fotos.length - 1] || null;
  const f = ultima ? lerJson(path.join(dir, ultima + '.json')) : null, convites = [];
  const lista = f && Array.isArray(f.promocoes) ? f.promocoes.map((p) => {
    const l = PROMO.umPorAnuncio(p.anuncios), quantos = (s) => l.filter((x) => x && x.status === s).length;
    const parteML = l.filter((x) => x && x.status === 'candidate' && num(x.meli_percentage) > 0);
    for (const x of parteML) if (/^MLB\d+$/.test(String(x.id))) convites.push({ anuncio: x.id, promo: p.id, promocao: p.name || TIPOS[p.type] || p.type, preco_hoje: num(x.original_price), preco_oferta: num(x.price), ml_paga_pct: num(x.meli_percentage), ml_paga: PROMO.parteDoML(x), loja_paga_pct: num(x.seller_percentage) });
    const ate = typeof p.finish_date === 'string' ? diaSP(Date.parse(p.finish_date)) : null;
    return { id: p.id, nome: p.name || TIPOS[p.type] || p.type, tipo: TIPOS[p.type] || p.type, situacao: p.status || null, ate: DIA.test(ate) ? ate : null, quando: require('./ml-promocoes-proposta').quando(p, hoje).diz, comeca: require('./ml-promocoes-proposta').quando(p, hoje).de, dentro: quantos('started'), vai_entrar: quantos('pending'), pode_entrar: quantos('candidate'), com_parte_do_ml: parteML.length, total: l.length };
  }) : [];
  convites.sort((x, y) => y.ml_paga_pct - x.ml_paga_pct || (x.anuncio < y.anuncio ? -1 : 1));
  const t = ultimaTentativa(dir), parou = t && f && !(Date.parse(f.lido_em) >= Date.parse(t.inicio)) || (t && !f) ? t : null, lendo = PROMO.rodando(o.CACHE_DIR);
  return { ligada: PROMO.ligada(), lendo, lido_em: f ? f.lido_em || null : null, parou: parou && !lendo ? { em: parou.inicio, erro: parou.erro || 'o sistema reiniciou no meio dela' } : null, dia: f ? ultima : null, lista: lista.sort((x, y) => y.dentro - x.dentro || y.pode_entrar - x.pode_entrar), convites: convites.slice(0, MAX_CONVITES), convites_total: convites.length, fotos: fotos.length, tentativa: ultimaTentativa(dir), hoje };
}

/* ── os anúncios da conta (contagem) ── */
function anuncios(o, dias, hoje) {
  /* a mais nova é a de TODAS (leitor parado há mais tempo que a janela não é "nunca leu" — Codex #1806); a comparação é que é da janela */
  const todas = FOTOS_ANUNCIOS.historico({ CACHE_DIR: o.CACHE_DIR, readJson: o.readJson, de: '0000-00-00', ate: hoje }), f = todas[todas.length - 1], h = todas.filter((q) => q.dia >= mais(hoje, -dias));
  if (!f) return null;
  const s = f.por_situacao || {}, m = FOTOS_ANUNCIOS.comparar(h);
  return { dia: f.dia, total: num(f.total), ativos: num(s.ativos), pausados: num(s.pausados), barrados: num(s.inativos_por_pendencia_ou_infracao), perdendo: num(f.perdendo_exposicao), full: num(f.no_full_ativos),
    desde: m ? m.de : null, mudou: m ? { ativos: m.ativos.diferenca, pausados: m.pausados.diferenca, barrados: m.inativos_por_pendencia_ou_infracao.diferenca, perdendo: m.perdendo_exposicao.diferenca } : null };
}

/* ── quem são ── */
const AGENTES = [
  { id: 'ads', nome: 'Leitor de Ads', tipo: 'olhos', faz: 'Toda madrugada lê as campanhas do Mercado Livre: gasto, cliques e o que o anúncio vendeu.' },
  { id: 'promocoes', nome: 'Leitor de promoções', tipo: 'olhos', faz: 'Toda madrugada guarda as promoções abertas, quem está dentro e onde o Mercado Livre paga parte do desconto.' },
  { id: 'anuncios', nome: 'Fiscal dos anúncios', tipo: 'olhos', faz: 'Conta por dia os anúncios ativos, pausados, barrados e perdendo exposição.' },
  { id: 'margem', nome: 'Fiscal da margem', tipo: 'olhos', faz: 'Lê cada anúncio ativo do Mercado Livre e calcula o que sobra no preço de hoje: custo, tarifa, frete e imposto.' },
  { id: 'piloto', nome: 'Vendedor Piloto', tipo: 'cerebro', montado: false, vai_mexer: 'preço, Ads e promoção', faz: 'Junta preço, Ads, promoção e estoque de cada anúncio e escreve o que faria, com o motivo, na aba Propostas.',
    falta: ['você definir a margem mínima', 'liberar nesta empresa (começou pela AMBTotal)'] },
  { id: 'preco', nome: 'Agente de preço', tipo: 'cerebro', montado: false, vai_mexer: 'preço do anúncio', faz: 'Vai propor subir ou baixar o preço pra vender o estoque no prazo, sem furar a margem mínima.',
    falta: ['você definir a margem mínima', 'você escolher os produtos e o prazo de cada um'] },
  { id: 'gaiola', nome: 'Gaiola', tipo: 'trava', faz: 'Vai conferir cada proposta e barrar a que fura a margem mínima, passa do limite de gasto ou mexe no mesmo produto cedo demais. Sem dado, não deixa passar.' },
  { id: 'ia', nome: 'Inteligência artificial', tipo: 'cerebro', faz: 'Vai explicar em português o que os números mostram. Os números continuam saindo da conta, não dela.' },
];
function estadoDoLeitor(ligado, motivo, ultima, tent, hoje) {
  if (!ligado) return { estado: 'desligado', detalhe: motivo };
  const falhou = tent && tent.erro && (!ultima || diaSP(Date.parse(tent.inicio)) >= mais(hoje, -1));
  if (falhou) return { estado: 'erro', detalhe: 'a última leitura falhou: ' + String(tent.erro).slice(0, 200) };
  if (!ultima) return { estado: 'esperando', detalhe: 'ainda sem nenhuma leitura guardada' };
  return ultima < mais(hoje, -ATRASO_DIAS) ? { estado: 'erro', detalhe: 'parado: a última leitura é do dia ' + ultima } : { estado: 'trabalhando', ultima };
}
function agentes(o, x) {
  const conf = CFG.carregar(o.CACHE_DIR, { empresa: o.empresa, env: o.env }), ia = IA.estado(conf.cfg, o.env);
  const de = {
    ads: estadoDoLeitor(x.ads.autorizada, 'a leitura de Ads não está liberada pra esta empresa', x.ads.ultima_foto, x.ads.tentativa, x.hoje),
    promocoes: estadoDoLeitor(x.promocoes.ligada, 'desligado no servidor', x.promocoes.dia, x.promocoes.tentativa, x.hoje),
    anuncios: estadoDoLeitor(true, '', x.anuncios && x.anuncios.dia, null, x.hoje),
    margem: estadoDoLeitor(x.margem.autorizada, 'começou pela AMBTotal; ainda não está liberado pra esta empresa', x.margem.dia, x.margem.tentativa, x.hoje),
    /* 27/12: em simulação — escreve, não mexe */
    piloto: x.simulacao.autorizada ? { falta: x.margem.piso_pct == null ? ['você definir a margem mínima'] : null, estado: x.simulacao.dia ? (x.simulacao.dia < mais(x.hoje, -ATRASO_DIAS) ? 'erro' : 'trabalhando') : 'esperando', detalhe: x.simulacao.dia ? 'em simulação: no dia ' + x.simulacao.dia.slice(8) + '/' + x.simulacao.dia.slice(5, 7) + ' olhou ' + x.simulacao.analisados + ' anúncios e escreveu ' + x.simulacao.propostas.length + (x.simulacao.propostas.length === 1 ? ' proposta' : ' propostas') : 'em simulação; ainda não rodou' } : { estado: 'esperando' },
    preco: conf.ok && conf.modo_efetivo !== 'desligado' ? { estado: 'esperando', detalhe: 'configurado em modo ' + conf.modo_efetivo + ', mas ainda fora da rotina' } : { estado: 'esperando', detalhe: conf.origem === 'arquivo' ? conf.desligado_por : null },
    gaiola: { estado: 'esperando', detalhe: 'pronta, ainda sem proposta pra conferir' },
    ia: { estado: ia.ligada ? 'esperando' : 'desligado', detalhe: ia.ligada ? 'liberada, ainda fora da rotina' : 'não gasta nada até você aprovar um limite de gasto' },
  };
  /* os que propõem dependem da margem por anúncio: onde ela ainda não é lida, é o 1º que falta */
  const falta = (a) => (x.margem.resumo ? [] : ['a margem de cada anúncio']).concat(a.falta.filter((f) => x.margem.piso_pct == null || f !== 'você definir a margem mínima'));
  return AGENTES.map((a) => Object.assign({ mexe: 'nada' }, a, a.falta ? { falta: falta(a) } : {}, de[a.id]));
}

/* ── o que cada um propôs: os dois diários ── */
/* o que ACONTECEU, pelo efeito gravado: "executar" é só a autorização (sem mão no preço, o efeito dela é "nenhum" — Codex #1806) */
const EFEITO = { executada: 'feita', falhou: 'tentou e falhou', pendente_aprovacao: 'espera o seu sim', simulada: 'só simulada' };
const SEM_EFEITO = { nada: 'nada a fazer', recusar: 'barrada', adiar: 'adiada', sombra: 'só simulada', aprovar: 'não foi feita', executar: 'não foi feita' };
const resultadoDe = (e) => (Object.hasOwn(EFEITO, e.efeito) ? EFEITO[e.efeito] : e.efeito === 'nenhum' && Object.hasOwn(SEM_EFEITO, e.decisao) ? SEM_EFEITO[e.decisao] : 'sem registro do resultado');
function decisoes(o, agora) {
  const mes = DIARIO.mesSP(agora), antes = DIARIO.mesSP(Date.parse(mes + '-01T12:00:00Z') - 20 * 86400000), l = []; let ilegiveis = 0;
  for (const m of [antes, mes]) { const r = DIARIO.lerMes(o.CACHE_DIR, m); ilegiveis += r.ilegiveis; for (const e of r.entradas) l.push({ em: e.em, agente: 'Agente de preço', sku: e.sku || null, anuncio: e.anuncio || null, de: num(e.preco_atual), para: num(e.preco_novo), resultado: resultadoDe(e), motivo: typeof e.motivo === 'string' ? e.motivo : e.codigo || null }); }
  let vendedor = null; try { const p = VDIARIO.placar(o.CACHE_DIR, { empresa: o.empresa }); vendedor = { recomendacoes: p.recomendacoes, decididas: p.dono.decididas, executadas: p.execucao.executadas_de_verdade }; } catch (e) { vendedor = null; }
  l.sort((a, b) => (String(a.em) < String(b.em) ? 1 : -1));
  return { total: l.length, lista: l.slice(0, MAX_DECISOES), ilegiveis, vendedor };
}

/* ── o que merece o seu olho: regra escrita, nada é feito sozinho ──
   26/12, o dono: "não tem como você criar uma forma da gente conseguir clicar e já cair nesses pontos" → `vai`: onde o clique cai. { aba, so? (a faixa da Margem), ordem? (do Ads), alvo? (o
   quadro da aba) } | { promo } | { problema } (a lista ao vivo, lib/ml-anuncios-problema). Sem `vai`, não há aonde ir */
function atencoes(x) {
  const l = [], poe = (nivel, onde, texto, vai) => l.push(Object.assign({ nivel, onde, texto }, vai ? { vai } : {})), R = (v) => 'R$ ' + v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  for (const a of x.agentes) if (a.estado === 'erro') poe('ruim', 'agentes', a.nome + ': ' + a.detalhe, ['ads', 'promocoes', 'margem'].includes(a.id) ? { aba: a.id } : null);
  for (const c of x.ads.campanhas) {
    if (c.situacao === 'paused') continue;   /* já pausada: não há o que decidir */
    const n = 'Campanha "' + (c.nome || c.id) + '"';
    if (c.saude.nivel === 'ruim') poe('ruim', 'ads', c.vendas === 0 ? n + ' gastou ' + R(c.gasto) + ' e não vendeu' : n + ' gastou ' + R(c.gasto) + ' pra vender ' + R(c.vendas), { aba: 'ads', alvo: 'campanhas' });
    if (c.saude.nivel === 'atencao') poe('atencao', 'ads', n + ' vende ' + R(c.retorno) + ' por real gasto; o alvo que está nela é ' + R(c.alvo), { aba: 'ads', alvo: 'campanhas' });
  }
  const nu = x.ads.por_anuncio ? x.ads.por_anuncio.lista.filter((a) => a.situacao.nivel === 'ruim') : [];
  if (nu.length) poe('ruim', 'ads', nu.length + (nu.length === 1 ? ' anúncio não paga' : ' anúncios não pagam') + ' o próprio Ads: ' + R(nu.reduce((t, a) => t + a.gasto, 0)) + ' gastos no período', { aba: 'ads', alvo: 'porAnuncio', ordem: 'depois+' });
  const M = x.margem.resumo;
  if (M && M.anuncios_prejuizo > 0) poe('ruim', 'margem', M.anuncios_prejuizo + (M.anuncios_prejuizo === 1 ? ' anúncio dá prejuízo' : ' anúncios dão prejuízo') + ' no preço de hoje, antes do Ads', { aba: 'margem', so: 'f0' });
  if (M && M.anuncios_abaixo > 0) poe('atencao', 'margem', M.anuncios_abaixo + (M.anuncios_abaixo === 1 ? ' anúncio' : ' anúncios') + ' abaixo da margem mínima de ' + String(x.margem.piso_pct).replace('.', ',') + '%' + (x.margem.piso_rs > 0 ? ' ou ' + R(x.margem.piso_rs) : ''), { aba: 'margem', so: 'abaixo' });
  if (M && M.anuncios_flex_prejuizo > 0) poe('atencao', 'margem', M.anuncios_flex_prejuizo + (M.anuncios_flex_prejuizo === 1 ? ' anúncio pode dar' : ' anúncios podem dar') + ' prejuízo quando a venda sai pelo Flex', { aba: 'margem', so: 'flex' });
  if (M && M.anuncios_atacado_prejuizo > 0) poe('ruim', 'margem', M.anuncios_atacado_prejuizo + (M.anuncios_atacado_prejuizo === 1 ? ' anúncio' : ' anúncios') + ' com prejuízo no preço de atacado', { aba: 'margem', so: 'atacado' });
  if (x.simulacao.esperando > 0) poe('oportunidade', 'propostas', x.simulacao.esperando + (x.simulacao.esperando === 1 ? ' proposta do Vendedor Piloto espera' : ' propostas do Vendedor Piloto esperam') + ' a sua resposta', { aba: 'propostas' });
  if (x.anuncios && x.anuncios.barrados > 0) poe('atencao', 'anuncios', x.anuncios.barrados + (x.anuncios.barrados === 1 ? ' anúncio barrado' : ' anúncios barrados') + ' pelo Mercado Livre (pendência ou infração)', { problema: 'barrados' });
  if (x.anuncios && x.anuncios.perdendo > 0) poe('atencao', 'anuncios', x.anuncios.perdendo + (x.anuncios.perdendo === 1 ? ' anúncio perdendo' : ' anúncios perdendo') + ' exposição na busca', { problema: 'perdendo' });
  for (const p of x.promocoes.lista) if (p.dentro > 0 && p.ate && p.ate >= x.hoje && p.ate <= mais(x.hoje, 7)) poe('atencao', 'promocoes', 'A promoção "' + p.nome + '" acaba em ' + p.ate.slice(8) + '/' + p.ate.slice(5, 7) + ' com ' + p.dentro + (p.dentro === 1 ? ' anúncio dentro' : ' anúncios dentro'), { promo: p.id });
  if (x.promocoes.convites_total > 0) poe('oportunidade', 'promocoes', x.promocoes.convites_total + (x.promocoes.convites_total === 1 ? ' convite' : ' convites') + ' de promoção em que o Mercado Livre paga parte do desconto', { aba: 'promocoes', alvo: 'convites' });
  const ordem = { ruim: 0, atencao: 1, oportunidade: 2 };
  return l.sort((a, b) => ordem[a.nivel] - ordem[b.nivel]);
}

/* a margem de cada anúncio (lib/ml-anuncios-margem), com a mínima dos agentes de preço quando ela está configurada */
function margemDosAnuncios(o) {
  const c = CFG.carregar(o.CACHE_DIR, { empresa: o.empresa, env: o.env || process.env });
  return MARGEM.montar({ empresa: o.empresa, CACHE_DIR: o.CACHE_DIR, readJson: o.readJson, agora: o.agora, piso_pct: c.ok && c.cfg.piso_margem_pct != null ? c.cfg.piso_margem_pct : null, piso_rs: c.ok && c.cfg.piso_margem_rs != null ? c.cfg.piso_margem_rs : null });
}

/** o: { empresa (id do cadastro), CACHE_DIR, readJson, dias? | per? | de? e ate?, agora?, env? } */
function montar(o) {
  for (const n of ['empresa', 'CACHE_DIR', 'readJson']) if (!o || !o[n]) throw new Error('lib/agentes-painel: falta ' + n);
  const agora = o.agora == null ? Date.now() : o.agora, hoje = diaSP(agora), j = janela(o, hoje); if (!j) throw new Error('período inválido');
  const dias = j.dias, ctx = Object.assign({}, o, { env: o.env || process.env });
  const x = { hoje, dias, periodo: j.chave, parcial: j.parcial, ads: adsML(ctx, j, hoje, agora), shopee: adsShopee(ctx, j), promocoes: promocoes(ctx, hoje), anuncios: anuncios(ctx, dias, hoje) };
  x.margem = margemDosAnuncios(ctx); x.simulacao = SIMULACAO.paraTela({ empresa: o.empresa, CACHE_DIR: o.CACHE_DIR, agora });
  x.ads.por_anuncio = x.ads.autorizada || x.ads.dias_lidos ? POR_ANUNCIO.montar({ CACHE_DIR: o.CACHE_DIR, de: j.ads[0], ate: j.ads[1], linhas: x.margem.linhas, agora }) : null;
  if (x.ads.por_anuncio && !x.ads.autorizada) x.ads.por_anuncio.perguntar = 0;
  delete x.margem.linhas;   /* a lista vai na rota dela */
  x.agentes = agentes(ctx, x); x.decisoes = decisoes(ctx, agora); x.atencoes = atencoes(x);
  for (const k of ['ads', 'promocoes', 'margem']) delete x[k].tentativa;
  return x;
}

/* ── a publicidade cobrada na fatura do ML, por descrição: o que não é Product Ads (a de Seguidores) não aparece na leitura das campanhas ── */
function publicidadeDaFatura(o, per) {
  const agora = o.agora == null ? Date.now() : o.agora, j = janela(typeof per === 'number' ? { dias: per } : per || {}, diaSP(agora));
  if (!j) throw new Error('período inválido');
  const [de, ate] = j.ads, dias = j.dias;
  const r = require('./checkout/chat-fatura-ml').consultar({ CACHE_DIR: o.CACHE_DIR, readJson: o.readJson, hoje: diaSP(agora), validarPeriodo: () => ({ de, ate, dias }) }, { de, ate, categoria: 'ads' });
  const seguidores = require('./agentes-seguidores').montar({ empresa: o.empresa, CACHE_DIR: o.CACHE_DIR, readJson: o.readJson, hoje: diaSP(agora) });   /* os últimos 30 dias, seja qual for o período */
  if (!r.disponivel) return { ok: true, disponivel: false, motivo: r.motivo, seguidores };
  return { ok: true, disponivel: true, seguidores, de, ate, cobre_de: r.fatura_cobre.de, cobre_ate: r.fatura_cobre.ate, sem_cobertura: r.fatura_cobre.de > ate || r.fatura_cobre.ate < de, linhas: r.linhas.map((l) => ({ nome: l.descricao, valor: l.valor, campanhas: /product ads/i.test(l.descricao) })) };
}

module.exports = { TIPOS, montar, margemDosAnuncios, publicidadeDaFatura, saude, AGENTES, PERIODOS, NOMEADOS, janela, GASTO_SEM_VENDA };
