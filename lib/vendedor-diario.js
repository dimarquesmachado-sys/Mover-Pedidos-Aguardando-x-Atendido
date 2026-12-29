'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   VENDEDOR PILOTO — O DIÁRIO (15/12/2026). Etapa 1 da revisão consolidada do ChatGPT (14/12), trazida pelo dono:
   "Registrar a situação encontrada, a recomendação, a decisão da gaiola, a decisão do proprietário, a execução e o
   resultado posteriormente observado." Desenho: docs/GIRASSOL-ADS-PILOTO.md.

   EVENTOS, NÃO LINHAS REESCRITAS. Cada recomendação ganha um id; tudo o que acontece com ela depois é um EVENTO novo,
   ligado pelo id — nada é apagado nem editado:
     · RECOMENDACAO — o que o vendedor viu, o que propôs e o que a gaiola disse (sai do cartão FINAL do vendedor);
     · DECISAO      — a decisão do dono (CONCORDO, DISCORDO, OUTRA_ESTRATEGIA, EXPLICAR, ADIAR, MINHA_DECISAO);
     · EXECUCAO     — o que aconteceu de fato (SIMULADA, NAO_EXECUTADA, … EXECUTADA, REVERTIDA);
     · RESULTADO    — o observado depois, com a classificação da experiência.
   Uma decisão nova ACRESCENTA um evento; a anterior fica pra auditoria.

   ONDE: `<pasta da empresa>/agentes-preco/vendedor-diario-AAAA-MM.jsonl` (o mês de São Paulo; só acrescenta). Separado do
   diário dos agentes de preço de propósito: a gaiola de preço conta mudanças de lá, e uma recomendação do vendedor em
   sombra não é mudança de preço.

   AS REGRAS QUE DEFINEM A PEÇA:
     · previsão ≠ simulação ≠ resultado real (GPT, seção 9). Ganho só se credita com EXECUÇÃO de verdade E comparação
       com o Controle; recomendação nunca executada nunca vira ganho — nem economia "projetada";
     · em modo SOMBRA nada é executado: EXECUTADA, PARCIALMENTE_EXECUTADA e REVERTIDA são recusadas;
     · "não é possível estimar" fica `null` — nunca zero;
     · só campos conhecidos (lista abaixo) — nada de comprador, pedido, endereço ou credencial;
     · gravar falhou → o erro SOBE (quem chama para): recomendação sem rastro é o pior caso;
     · CONCORDO mede aceitação, não desempenho: o placar mostra os dois separados.
   ───────────────────────────────────────────────────────────────────────────── */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const EMPRESAS = require('./empresas');

const PASTA = 'agentes-preco';
const TIPOS = ['RECOMENDACAO', 'DECISAO', 'EXECUCAO', 'RESULTADO'];
const DECISOES_DONO = ['CONCORDO', 'DISCORDO', 'OUTRA_ESTRATEGIA', 'EXPLICAR', 'ADIAR', 'MINHA_DECISAO'];
const EXECUCOES = ['SIMULADA', 'NAO_EXECUTADA', 'PENDENTE_APROVACAO', 'APROVADA', 'EXECUTADA', 'PARCIALMENTE_EXECUTADA',
  'RECUSADA', 'FALHOU', 'CANCELADA', 'EXPIRADA', 'REVERTIDA'];
/* o que só existe quando algo foi aplicado de verdade */
const EXECUCOES_REAIS = ['EXECUTADA', 'PARCIALMENTE_EXECUTADA', 'REVERTIDA'];
const CLASSIFICACOES = ['SUPERIOR_AO_CONTROLE', 'INFERIOR_AO_CONTROLE', 'EQUIVALENTE_AO_CONTROLE', 'INCONCLUSIVO', 'DADOS_INSUFICIENTES',
  'NAO_EXECUTADO', 'SIMULACAO', 'AGUARDANDO_ATRIBUICAO', 'INTERFERENCIA_EXTERNA', 'EXPERIENCIA_INTERROMPIDA'];
/* classificações que afirmam algo contra o Controle — só com execução real */
const CLASSIFICACOES_COMPARATIVAS = ['SUPERIOR_AO_CONTROLE', 'INFERIOR_AO_CONTROLE', 'EQUIVALENTE_AO_CONTROLE'];
/* (Codex #1319) o que entra no DESEMPENHO: as observações conclusivas. Inconclusivo, dado insuficiente, interferência,
   aguardando atribuição, não executado e interrompido ficam à parte — nem melhoram nem pioram o placar */
const CLASSIFICACOES_AVALIAVEIS = CLASSIFICACOES_COMPARATIVAS.concat(['SIMULACAO']);
const DIRECOES = ['MELHORA', 'PIORA', 'NEUTRA'];
const CONFIANCAS = ['alta', 'media', 'baixa', 'nenhuma'];
const MODOS = ['sombra', 'aprovar', 'executar'];

/* os campos de cada tipo de evento (o resto é descartado) */
const CAMPOS = {
  RECOMENDACAO: ['rodada', 'ciclo', 'modo', 'origem', 'vendedor', 'estrategia', 'versao_estrategia', 'versao_regras', 'sku', 'familia', 'anuncio',
    'campanha', 'curva', 'conta_ml', 'anunciante', 'dados_de', 'situacao', 'diagnostico', 'problemas', 'oportunidades', 'justificativa',
    'dados_ausentes', 'confianca', 'previsao', 'gaiola', 'acoes', 'reserva_id', 'reserva_versao', 'proposta_id'],
  DECISAO: ['decisao', 'quem', 'justificativa', 'valores', 'estrategia_alternativa', 'prazo_dias', 'nova_analise', 'substitui'],
  EXECUCAO: ['status', 'antes', 'aplicado', 'quem', 'divergencia', 'reserva_usada', 'reserva_liberada', 'conciliacao'],
  /* (Codex #1319) a PREVISÃO não entra no resultado: ela é a da recomendação, gravada antes — o resultado só traz o observado */
  RESULTADO: ['periodo', 'provisorio', 'observado', 'contribuicao_observada', 'direcao_observada',
    'contra_controle', 'contra_base', 'interferencias', 'classificacao'],
};
const TETO_LINHA = 32 * 1024;

function diaSP(agora) { return new Date(agora).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }); }
function mesSP(agora) { return diaSP(agora).slice(0, 7); }
function arquivoDoMes(dir, mes) { return path.join(String(dir || ''), PASTA, 'vendedor-diario-' + mes + '.jsonl'); }
function _n(v) { return typeof v === 'number' && Number.isFinite(v) ? v : null; }
function _r(v) { return Math.round(v * 100) / 100; }
function _chave(e) { const c = e ? EMPRESAS.canonico(String(e)) : null; return c ? String(c) : ''; }

function _terminaSemQuebra(arq) {
  let fd;
  try { fd = fs.openSync(arq, 'r'); } catch (e) { if (e && e.code === 'ENOENT') return false; throw e; }
  try {
    const tam = fs.fstatSync(fd).size;
    if (!tam) return false;
    const b = Buffer.alloc(1);
    fs.readSync(fd, b, 0, 1, tam - 1);
    return b[0] !== 0x0a;
  } finally { fs.closeSync(fd); }
}

/* todos os eventos da empresa, de todos os meses, na ordem em que foram gravados */
function _todos(dir) {
  let nomes = [];
  try { nomes = fs.readdirSync(path.join(String(dir || ''), PASTA)); } catch (e) { if (e && e.code === 'ENOENT') return { eventos: [], ilegiveis: 0 }; throw e; }
  const eventos = [];
  let ilegiveis = 0;
  for (const n of nomes.sort()) {
    if (!/^vendedor-diario-\d{4}-\d{2}\.jsonl$/.test(n)) continue;
    const txt = fs.readFileSync(path.join(String(dir), PASTA, n), 'utf8');
    for (const l of txt.split('\n')) {
      if (!l.trim()) continue;
      try { const o = JSON.parse(l); if (o && typeof o === 'object' && TIPOS.includes(o.tipo)) eventos.push(o); else ilegiveis++; } catch (e) { ilegiveis++; }
    }
  }
  return { eventos, ilegiveis };
}

/* o estado de uma recomendação, dobrando os eventos dela na ordem */
function _estado(eventos, id) {
  const ev = eventos.filter((e) => e.id === id);
  if (!ev.length) return null;
  const rec = ev.find((e) => e.tipo === 'RECOMENDACAO') || null;
  const ultimo = (t) => { const l = ev.filter((e) => e.tipo === t); return l.length ? l[l.length - 1] : null; };
  const execs = ev.filter((e) => e.tipo === 'EXECUCAO');
  return { id, empresa: rec ? rec.empresa : ev[0].empresa, recomendacao: rec, decisao: ultimo('DECISAO'), decisoes: ev.filter((e) => e.tipo === 'DECISAO'),
    execucao: ultimo('EXECUCAO'), executada_de_verdade: execs.some((e) => EXECUCOES_REAIS.includes(e.status)),
    aplicada_alguma_vez: execs.some((e) => ['EXECUTADA', 'PARCIALMENTE_EXECUTADA'].includes(e.status)), resultado: ultimo('RESULTADO'), eventos: ev };
}

function _comparacaoCompleta(cc) { return !!(cc && _n(cc.incremental) != null && _n(cc.controle) != null); }

function _validar(tipo, e, estado) {
  if (tipo === 'RECOMENDACAO') {
    if (estado) throw new Error('diário do vendedor: a recomendação ' + e.id + ' já existe');
    if (!MODOS.includes(e.modo)) throw new Error('diário do vendedor: modo desconhecido "' + e.modo + '"');
    if (!e.sku || !e.estrategia) throw new Error('diário do vendedor: recomendação sem SKU ou sem estratégia');
    /* (Etapa 4) quem propôs: o algoritmo ou a IA — os placares nunca se misturam */
    if (!['algoritmo', 'ia'].includes(e.origem)) throw new Error('diário do vendedor: origem desconhecida "' + e.origem + '" (algoritmo ou ia)');
    const c = e.confianca && e.confianca.nivel;
    if (c != null && !CONFIANCAS.includes(c)) throw new Error('diário do vendedor: confiança desconhecida "' + c + '"');
    const p = e.previsao || {};
    if (p.direcao != null && !DIRECOES.includes(p.direcao)) throw new Error('diário do vendedor: direção prevista desconhecida');
    /* "não é possível estimar" é null — um zero aqui seria ganho/perda inventado */
    if (p.contribuicao_mes !== null && p.contribuicao_mes !== undefined && _n(p.contribuicao_mes) == null) throw new Error('diário do vendedor: contribuição prevista inválida');
    return;
  }
  if (!estado || !estado.recomendacao) throw new Error('diário do vendedor: ' + tipo + ' sem a recomendação ' + e.id);
  if (tipo === 'DECISAO') {
    if (!DECISOES_DONO.includes(e.decisao)) throw new Error('diário do vendedor: decisão do dono desconhecida "' + e.decisao + '"');
    if (['OUTRA_ESTRATEGIA', 'MINHA_DECISAO'].includes(e.decisao) && !e.estrategia_alternativa && !e.valores) throw new Error('diário do vendedor: ' + e.decisao + ' sem a estratégia ou os valores do dono');
    return;
  }
  if (tipo === 'EXECUCAO') {
    if (!EXECUCOES.includes(e.status)) throw new Error('diário do vendedor: execução desconhecida "' + e.status + '"');
    if (EXECUCOES_REAIS.includes(e.status) && estado.recomendacao.modo === 'sombra') throw new Error('diário do vendedor: em SOMBRA nada é executado (' + e.status + ' recusado)');
    /* aplicar pede a decisão do dono que autorize; DESFAZER pede só que algo tenha sido aplicado antes (Codex #1319: o dono
       pode retirar a aprovação depois de aplicar — o desfazer tem que poder ser registrado) */
    if (e.status === 'REVERTIDA') {
      if (!estado.aplicada_alguma_vez) throw new Error('diário do vendedor: REVERTIDA sem nada aplicado antes');
    } else if (EXECUCOES_REAIS.includes(e.status) && !(estado.decisao && ['CONCORDO', 'MINHA_DECISAO', 'OUTRA_ESTRATEGIA'].includes(estado.decisao.decisao))) {
      throw new Error('diário do vendedor: execução real sem decisão do dono que a autorize');
    }
    return;
  }
  if (tipo === 'RESULTADO') {
    if (!CLASSIFICACOES.includes(e.classificacao)) throw new Error('diário do vendedor: classificação desconhecida "' + e.classificacao + '"');
    if (e.direcao_observada != null && !DIRECOES.includes(e.direcao_observada)) throw new Error('diário do vendedor: direcao_observada desconhecida');
    /* (Codex #1319) a previsão é a da recomendação: um resultado que traga OUTRA previsão é recusado (senão a previsão errada
       viraria certa reescrevendo o "previsto" depois de ver o observado) */
    const pv = estado.recomendacao.previsao || {};
    if (e.direcao_prevista !== undefined && e.direcao_prevista !== (pv.direcao == null ? null : pv.direcao)) throw new Error('diário do vendedor: a direção prevista é a da recomendação (' + pv.direcao + ')');
    if (e.contribuicao_prevista !== undefined && e.contribuicao_prevista !== (pv.contribuicao_mes == null ? null : pv.contribuicao_mes)) throw new Error('diário do vendedor: a contribuição prevista é a da recomendação (' + pv.contribuicao_mes + ')');
    /* comparação contra o Controle e ganho incremental só existem com execução de verdade */
    if (!estado.executada_de_verdade) {
      if (CLASSIFICACOES_COMPARATIVAS.includes(e.classificacao)) throw new Error('diário do vendedor: "' + e.classificacao + '" sem execução real — use NAO_EXECUTADO ou SIMULACAO');
      if (e.contra_controle && _n(e.contra_controle.incremental) != null) throw new Error('diário do vendedor: ganho incremental sem execução real (não avaliável)');
    }
    /* (Codex #1319) a comparação traz os DOIS números: o incremental e o que o Controle fez no mesmo período */
    if (CLASSIFICACOES_COMPARATIVAS.includes(e.classificacao) && !_comparacaoCompleta(e.contra_controle)) {
      throw new Error('diário do vendedor: "' + e.classificacao + '" precisa da comparação com o Controle');
    }
  }
}

/**
 * Acrescenta um evento. e: { tipo, empresa, id (da recomendação — a RECOMENDACAO pode vir sem: o diário cria), …campos do tipo }.
 * Lança se o evento não fecha ou o disco recusa. Devolve o evento gravado.
 */
function registrar(dir, entrada, opcoes) {
  const agora = (opcoes && typeof opcoes.agora === 'number') ? opcoes.agora : Date.now();
  const e = Object.assign({}, entrada || {});
  if (!TIPOS.includes(e.tipo)) throw new Error('diário do vendedor: tipo de evento desconhecido "' + e.tipo + '"');
  const empresa = _chave(e.empresa);
  if (!empresa) throw new Error('diário do vendedor: empresa fora do cadastro: ' + e.empresa);
  if (e.tipo === 'RECOMENDACAO' && !e.id) e.id = empresa + '-' + diaSP(agora) + '-' + crypto.randomUUID();
  if (typeof e.id !== 'string' || !e.id) throw new Error('diário do vendedor: evento sem o id da recomendação');
  const { eventos } = _todos(dir);
  const estado = _estado(eventos, e.id);
  /* o id é da empresa: evento de uma empresa não entra na recomendação de outra */
  if (estado && estado.empresa !== empresa) throw new Error('diário do vendedor: a recomendação ' + e.id + ' é de outra empresa');
  _validar(e.tipo, e, estado);
  const linha = { em: new Date(agora).toISOString(), tipo: e.tipo, empresa, id: e.id };
  for (const k of CAMPOS[e.tipo]) if (e[k] !== undefined) linha[k] = e[k];
  const txt = JSON.stringify(linha);
  if (txt.length > TETO_LINHA) throw new Error('diário do vendedor: evento grande demais (' + txt.length + ' bytes)');
  const arq = arquivoDoMes(dir, mesSP(agora));
  fs.mkdirSync(path.dirname(arq), { recursive: true });
  fs.appendFileSync(arq, (_terminaSemQuebra(arq) ? '\n' : '') + txt + '\n');
  return linha;
}

/** A recomendação a partir do cartão FINAL do vendedor (lib/vendedor-piloto.js) — o mesmo número que o dono viu. */
function daCartao(card, ctx) {
  const c = card || {}, x = ctx || {};
  const contrib = c.contribuicao_adicional || {};
  const direcao = { SUBIR_PRECO: 'MELHORA', ACELERAR_GIRO: 'MELHORA', PARTICIPAR_PROMOCAO: 'MELHORA', AUMENTAR_ADS: 'MELHORA',
    CORTAR_DESPERDICIO: 'MELHORA', REDUZIR_ADS: 'MELHORA', PRESERVAR_ESTOQUE: 'NEUTRA', MANTER_CAMPANHA: 'NEUTRA', NADA_A_FAZER: 'NEUTRA',
    EVITAR_BAIXAR: 'NEUTRA' }[c.estrategia] || null;
  return {
    tipo: 'RECOMENDACAO', empresa: x.empresa, rodada: x.rodada, ciclo: x.ciclo, modo: c.modo || 'sombra', origem: x.origem || 'algoritmo', vendedor: x.vendedor || 'Piloto',
    estrategia: c.estrategia, versao_estrategia: x.versao_estrategia, versao_regras: x.versao_regras, sku: c.sku, familia: x.familia,
    anuncio: c.anuncio, campanha: x.campanha, curva: c.curva, conta_ml: x.conta_ml, anunciante: x.anunciante, dados_de: x.dados_de,
    situacao: { preco: c.preco, ads: c.ads, margem: c.margem },
    diagnostico: c.diagnostico, problemas: c.problemas, oportunidades: c.oportunidades, justificativa: c.justificativa,
    dados_ausentes: c.estrategia === 'FALTAM_DADOS' ? c.problemas : [], confianca: c.confianca,
    previsao: { acao: c.estrategia_texto, preco: c.preco, ads: c.ads, acoes: c.acoes, direcao,
      contribuicao_mes: _n(contrib.valor_mes), contribuicao_texto: contrib.texto || null, se_vendas_iguais: _n(contrib.se_vendas_iguais),
      economia_bruta_mes: _n(contrib.economia_bruta_mes), risco: c.risco, prazo_dias: c.prazo_avaliacao_dias, parada: c.condicao_parada },
    gaiola: c.gaiola, acoes: c.acoes, reserva_id: x.reserva_id, reserva_versao: x.reserva_versao, proposta_id: x.proposta_id,
  };
}

/** O estado de uma recomendação (todos os eventos dela, dobrados). */
function historia(dir, id) { return _estado(_todos(dir).eventos, id); }

/**
 * O placar do vendedor — o que a simulação PODE provar, separado do que só a execução real prova.
 * opcoes: { empresa, de?, ate? (AAAA-MM-DD, pela data da recomendação) }
 */
function placar(dir, opcoes) {
  const o = opcoes || {};
  const empresa = _chave(o.empresa);
  if (!empresa) throw new Error('placar: empresa fora do cadastro: ' + o.empresa);
  const { eventos, ilegiveis } = _todos(dir);
  const ids = [...new Set(eventos.filter((e) => e.tipo === 'RECOMENDACAO' && e.empresa === empresa &&
    (!o.de || diaSP(Date.parse(e.em)) >= o.de) && (!o.ate || diaSP(Date.parse(e.em)) <= o.ate)).map((e) => e.id))];
  const est = ids.map((id) => _estado(eventos, id));
  const contagem = (lista, chave) => Object.fromEntries(lista.map((v) => [v, est.filter((s) => chave(s) === v).length]));

  /* 8.8 — a aceitação do dono (separada do desempenho) */
  const decididas = est.filter((s) => s.decisao);
  const dono = { decididas: decididas.length, por_decisao: contagem(DECISOES_DONO, (s) => s.decisao && s.decisao.decisao) };

  /* 8.2 / 8.3 / 8.4 — previsões AVALIÁVEIS: as que têm resultado com as duas direções (e, pro erro em reais, os dois números) */
  const comResultado = est.filter((s) => s.resultado && !s.resultado.provisorio);
  /* (Codex #1319) a previsão vem da RECOMENDAÇÃO; só os resultados conclusivos entram no desempenho */
  const prev = (s) => (s.recomendacao && s.recomendacao.previsao) || {};
  const conclusivos = comResultado.filter((s) => CLASSIFICACOES_AVALIAVEIS.includes(s.resultado.classificacao));
  const avaliaveis = conclusivos.filter((s) => prev(s).direcao && s.resultado.direcao_observada);
  const acerta = (s) => prev(s).direcao === s.resultado.direcao_observada;
  const acertos = avaliaveis.filter(acerta).length;
  const comValor = conclusivos.filter((s) => _n(prev(s).contribuicao_mes) != null && _n(s.resultado.contribuicao_observada) != null);
  const erros = comValor.map((s) => s.resultado.contribuicao_observada - prev(s).contribuicao_mes);
  const calibracao = {};
  for (const nivel of CONFIANCAS) {
    const l = avaliaveis.filter((s) => s.recomendacao.confianca && s.recomendacao.confianca.nivel === nivel);
    calibracao[nivel] = { avaliaveis: l.length, acerto_pct: l.length ? _r(l.filter(acerta).length / l.length * 100) : null };
  }
  const inconclusivos = comResultado.filter((s) => !CLASSIFICACOES_AVALIAVEIS.includes(s.resultado.classificacao)).length;

  /* 8.1 / 9 — o ganho INCREMENTAL só das executadas de verdade, comparadas ao Controle. O resto: "não avaliável" */
  const reais = est.filter((s) => s.executada_de_verdade && s.resultado && !s.resultado.provisorio &&
    CLASSIFICACOES_COMPARATIVAS.includes(s.resultado.classificacao) && _comparacaoCompleta(s.resultado.contra_controle));
  const projetadoNaoExecutado = _r(est.filter((s) => !s.executada_de_verdade).reduce((t, s) => t + (_n(s.recomendacao.previsao && s.recomendacao.previsao.economia_bruta_mes) || 0), 0));

  /* (Etapa 4) o acerto da IA medido à parte do algoritmo */
  const porOrigem = {};
  for (const og of ['algoritmo', 'ia']) {
    const l = avaliaveis.filter((s) => (s.recomendacao.origem || 'algoritmo') === og);
    /* (Codex #1326) a calibração da confiança também por origem: a "alta" da IA e a "alta" do algoritmo não se misturam */
    const cal = {};
    for (const nivel of CONFIANCAS) {
      const k = l.filter((s) => s.recomendacao.confianca && s.recomendacao.confianca.nivel === nivel);
      cal[nivel] = { avaliaveis: k.length, acerto_pct: k.length ? _r(k.filter(acerta).length / k.length * 100) : null };
    }
    porOrigem[og] = { recomendacoes: est.filter((s) => (s.recomendacao.origem || 'algoritmo') === og).length, avaliaveis: l.length,
      acerto_direcao_pct: l.length ? _r(l.filter(acerta).length / l.length * 100) : null, calibracao: cal };
  }
  const porEstrategia = {};
  for (const s of est) {
    const k = s.recomendacao.estrategia;
    const p = porEstrategia[k] || (porEstrategia[k] = { recomendacoes: 0, avaliaveis: 0, acertos: 0, executadas: 0 });
    p.recomendacoes++;
    if (avaliaveis.includes(s)) { p.avaliaveis++; if (acerta(s)) p.acertos++; }
    if (s.executada_de_verdade) p.executadas++;
  }

  return {
    empresa, recomendacoes: est.length, ilegiveis,
    dono,
    previsao: {
      avaliaveis: avaliaveis.length, acerto_direcao_pct: avaliaveis.length ? _r(acertos / avaliaveis.length * 100) : null,
      erro_medio_absoluto: erros.length ? _r(erros.reduce((t, v) => t + Math.abs(v), 0) / erros.length) : null,
      vies_medio: erros.length ? _r(erros.reduce((t, v) => t + v, 0) / erros.length) : null,
      calibracao, inconclusivos,
    },
    execucao: { executadas_de_verdade: est.filter((s) => s.executada_de_verdade).length, nao_executadas: est.filter((s) => !s.executada_de_verdade).length },
    ganho_incremental: reais.length ? { avaliadas: reais.length, total_mes: _r(reais.reduce((t, s) => t + s.resultado.contra_controle.incremental, 0)) }
      : { avaliadas: 0, total_mes: null, texto: 'NÃO AVALIÁVEL: nenhuma recomendação executada de verdade e comparada ao Controle' },
    /* o que foi só PROJETADO e não executado: mostrado à parte, nunca somado ao ganho */
    projetado_nao_executado: { economia_bruta_mes: projetadoNaoExecutado, texto: 'projeção de recomendações não executadas — não é ganho' },
    por_estrategia: porEstrategia,
    por_origem: porOrigem,
  };
}

module.exports = { registrar, daCartao, historia, placar, arquivoDoMes, TIPOS, DECISOES_DONO, EXECUCOES, CLASSIFICACOES, DIRECOES, PASTA };
