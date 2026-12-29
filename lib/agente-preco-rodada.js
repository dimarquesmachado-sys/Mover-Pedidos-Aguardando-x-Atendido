'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   AGENTES DE PREÇO — A RODADA (13/12/2026). Desenho: docs/AGENTES-PRECO.md.

   Uma rodada = pra cada anúncio observado da empresa: a estratégia propõe → mede-se a margem no preço novo (e no de
   hoje) → a gaiola julga → o diário registra. É a mesma sequência em todos os modos; o que muda é o EFEITO:
     sombra     efeito `simulada`           — conta no intervalo e no teto do dia, como se tivesse sido feito;
     aprovacao  efeito `pendente_aprovacao` — espera o dono (a tela e a fila entram no PR da aprovação);
     autonomo   efeito `nenhum`, código SEM_MAOS — enquanto a MÃO da ação não existir, "passou na gaiola" não mexe em
                nada e o diário diz isso com todas as letras. Quando a mão entrar (PR próprio), a ordem vai ser:
                registrar a INTENÇÃO → chamar o marketplace → ler o preço de volta → registrar o resultado.

   O que a rodada NÃO faz: buscar dado. Quem chama entrega as OBSERVAÇÕES (preço, estoque, ritmo, situação do anúncio) e
   a função que mede a margem num preço (`margemDe`). Assim a mesma rodada serve às três empresas e às próximas, e os
   testes rodam o caminho inteiro sem marketplace nenhum.

   AS TRAVAS DA PRÓPRIA RODADA:
     · uma rodada por empresa de cada vez (a segunda chamada volta "já tem uma em andamento" — duas juntas contariam o
       teto do dia em dobro);
     · o diário com linha ilegível (processo morto no meio da escrita) = não sei o que já foi feito → a gaiola recebe
       histórico DESCONHECIDO e adia tudo (NAO_SEI_HISTORICO) até alguém olhar;
     · o diário não gravou → a rodada PARA ali e diz em qual proposta parou. Nenhum efeito sem registro.
   ───────────────────────────────────────────────────────────────────────────── */

const configPeca = require('./agente-preco-config');
const gaiola = require('./agente-preco-gaiola');
const diario = require('./agente-preco-diario');
const { ESTRATEGIAS } = require('./agente-preco-estrategias');

const _emAndamento = new Set();

function _canon(id) { try { return require('./empresas').canonico(id) || null; } catch (e) { return null; } }
function _msg(e) { return String((e && e.message) || e); }

/* ORDEM FIXA (13/12/2026 — revisão do ChatGPT no piloto Girassol Ads: "a ordem dos produtos influencia as decisões";
   lá, invertendo as 90 linhas, 20 anúncios mudavam de verba). Aqui o mesmo defeito existia no TETO DO DIA: quando o teto
   aperta, quem mudava era quem chegava primeiro na lista. Agora a ordem sai do CONTEÚDO, nunca da chegada:
     1º o anúncio há mais tempo sem mudança (feita ou simulada) — o nunca mexido vem antes de todos; sem isso os mesmos
        SKUs ganhariam a vez todo dia e o resto nunca;
     2º o SKU; 3º o anúncio; e, entre observações repetidas do mesmo anúncio, o conteúdo inteiro.
   Histórico desconhecido (diário ilegível) = sem o 1º critério; a gaiola adia tudo nesse caso de qualquer jeito.
   A prioridade pelo GANHO esperado (qual mudança vale mais) é desenho da etapa 13 do Girassol Ads — não entra aqui. */
function _cmp(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
function _ordemFixa(observacoes, ultimaPorAnuncio) {
  const ultima = new Map(Object.entries(ultimaPorAnuncio || {}));
  const chave = (o) => {
    const anuncio = o && o.anuncio != null ? String(o.anuncio) : '';
    const t = ultima.has(anuncio) ? ultima.get(anuncio) : -Infinity;
    let tudo; try { tudo = JSON.stringify(o) || ''; } catch (e) { tudo = ''; }
    return { t, sku: String((o && o.sku) || '').trim(), anuncio, tudo };
  };
  return observacoes.map((o) => ({ o, k: chave(o) })).sort((a, b) =>
    (a.k.t !== b.k.t ? (a.k.t < b.k.t ? -1 : 1) : 0) || _cmp(a.k.sku, b.k.sku) || _cmp(a.k.anuncio, b.k.anuncio) || _cmp(a.k.tudo, b.k.tudo)
  ).map((x) => x.o);
}

/**
 * o: { empresa, dir, observacoes: [obs], margemDe: async (obs, preco) → margemUnitaria, agora?, receita_mes?, params?,
 *      config? (o retorno de carregar; sem ele, lê do disco), env? }
 * obs: { sku, canal, anuncio, preco_atual, saldo, venda_dia, anuncio_info: { status, automatizado, promocao_ativa } }
 */
async function rodada(o) {
  const x = o || {};
  const agora = typeof x.agora === 'number' ? x.agora : Date.now();
  const chave = _canon(x.empresa) || String(x.empresa || '');
  if (!chave) return { rodou: false, motivo: 'empresa não informada' };
  if (_emAndamento.has(chave)) return { rodou: false, motivo: 'já tem uma rodada em andamento nesta empresa' };
  _emAndamento.add(chave);
  try {
    /* Codex #1294: o FREIO vale na hora, em qualquer caminho — inclusive com a configuração entregue pronta (que não passa
       pelo carregar, onde o freio era conferido). Conferido aqui, na porta da rodada, antes de tudo. */
    if (configPeca.freado(x.empresa, x.env)) return { rodou: false, motivo: 'freio AGENTES_PRECO_DESLIGAR', erros: [] };
    const conf = x.config || configPeca.carregar(x.dir, { empresa: x.empresa, env: x.env });
    if (!conf || conf.modo_efetivo === 'desligado') return { rodou: false, motivo: (conf && conf.desligado_por) || 'desligado', erros: (conf && conf.erros) || [] };
    /* configuração entregue pronta por quem chama tem que ser a conferida (o retorno de carregar), nunca um objeto cru */
    if (conf.ok !== true || !conf.cfg || !Array.isArray(conf.cfg.skus)) return { rodou: false, motivo: 'configuração recusada', erros: conf.erros || [] };
    /* Codex #1294: e tem que ser DESTA empresa — a configuração da AMB entregue a uma rodada da Girassol julgaria os anúncios
       da Girassol com a lista e os pisos da AMB e gravaria decisões "da AMB" no diário da Girassol */
    if (conf.cfg.empresa !== chave) return { rodou: false, motivo: 'a configuração é de outra empresa (' + conf.cfg.empresa + ')', erros: [] };
    if (typeof x.margemDe !== 'function') return { rodou: false, motivo: 'sem a função que mede a margem' };
    if (!Array.isArray(x.observacoes)) return { rodou: false, motivo: 'sem a lista de observações' };
    const cfg = conf.cfg;
    const estrategia = ESTRATEGIAS[cfg.estrategia];
    if (!estrategia) return { rodou: false, motivo: 'estratégia desconhecida: ' + cfg.estrategia };

    let rec;
    try { rec = diario.recentes(x.dir, { agora }); } catch (e) { return { rodou: false, motivo: 'o diário não pôde ser lido: ' + _msg(e) }; }
    const historico = rec.ilegiveis > 0 ? null : rec.historico.slice();
    let acoesHoje = rec.ilegiveis > 0 ? null : rec.acoes_hoje;

    const resumo = { rodou: true, ok: true, empresa: cfg.empresa, modo: conf.modo_efetivo, estrategia: cfg.estrategia,
      observados: x.observacoes.length, fora_da_lista: 0, de_outra_empresa: 0, pulados: [], propostas: 0, decisoes: {}, registradas: 0,
      diario_ilegivel: rec.ilegiveis };
    const rodadaId = cfg.empresa + '-' + new Date(agora).toISOString();

    /* Codex #1298: a ordem usa a última mudança em TODOS os meses (não a janela de 2 meses do `recentes`, que igualaria o
       mexido há 3 meses ao nunca mexido). Falha ao ler = sem o 1º critério (a ordem segue fixa pelo conteúdo). */
    let ultimas = null;
    if (historico) { try { ultimas = diario.ultimasMudancas(x.dir).ultima; } catch (e) { ultimas = null; } }
    for (const obs of _ordemFixa(x.observacoes, ultimas)) {
      if (!obs || !cfg.skus.includes(String(obs.sku || '').trim())) { resumo.fora_da_lista++; continue; }
      const sku = String(obs.sku).trim();
      /* 28/12 (Codex A141): a observação que diz ser de OUTRA empresa não é julgada aqui (o SKU é o mesmo, o custo e o preço são da outra) */
      if (obs.empresa != null && _canon(obs.empresa) !== chave) { resumo.de_outra_empresa++; continue; }
      const prazo = cfg.prazo_por_sku[sku] != null ? cfg.prazo_por_sku[sku] : cfg.prazo_dias_padrao;
      let r;
      try { r = estrategia(Object.assign({}, obs, { empresa: cfg.empresa, sku, prazo_dias: prazo }), x.params); }
      catch (e) { resumo.pulados.push({ sku, anuncio: obs.anuncio || null, motivo: 'a estratégia falhou: ' + _msg(e) }); continue; }
      if (r && r.pulou) resumo.pulados.push({ sku, anuncio: obs.anuncio || null, motivo: r.pulou });

      for (const prop of (r && r.propostas) || []) {
        resumo.propostas++;
        let margem, margemAtual = null;
        try { margem = await x.margemDe(obs, prop.preco_novo); } catch (e) { margem = { ok: false, preco: prop.preco_novo, falta: ['a medição falhou: ' + _msg(e)] }; }
        try { margemAtual = await x.margemDe(obs, prop.preco_atual); } catch (e) { margemAtual = null; }
        const av = gaiola.avaliar(prop, { config: conf, anuncio: obs.anuncio_info, historico, acoes_hoje: acoesHoje,
          estoque_saldo: obs.saldo, receita_mes: x.receita_mes, margem, margem_atual: margemAtual, agora });

        let efeito = 'nenhum', codigo = av.codigo, motivo = av.motivo;
        if (av.decisao === 'sombra') efeito = 'simulada';
        else if (av.decisao === 'aprovar') efeito = 'pendente_aprovacao';
        else if (av.decisao === 'executar') { codigo = 'SEM_MAOS'; motivo = 'passou na gaiola, mas a mão desta ação ainda não existe — nada foi mexido no anúncio'; }

        try {
          diario.registrar(x.dir, {
            empresa: cfg.empresa, estrategia: prop.estrategia || cfg.estrategia, sku: prop.sku, canal: prop.canal, anuncio: prop.anuncio,
            acao: prop.acao, preco_atual: prop.preco_atual, preco_novo: prop.preco_novo, decisao: av.decisao, codigo, motivo,
            motivo_estrategia: prop.motivo, detalhes: av.detalhes, margem: (margem && margem.ok) ? { mc: margem.mc, mc_pct: margem.mc_pct, componentes: margem.componentes, pos_ads: margem.pos_ads } : null,
            efeito, rodada: rodadaId,
          }, { agora });
        } catch (e) {
          resumo.ok = false;
          resumo.parou = 'o diário não gravou (' + _msg(e) + ') — rodada parada no SKU ' + sku + ', anúncio ' + prop.anuncio;
          return resumo;
        }
        resumo.registradas++;
        resumo.decisoes[av.decisao] = (resumo.decisoes[av.decisao] || 0) + 1;
        /* a sombra conta como feita: a próxima proposta desta rodada já enxerga o intervalo e o teto do dia */
        if (efeito === 'simulada' && historico) { historico.push({ anuncio: prop.anuncio, em: new Date(agora).toISOString(), efeito }); acoesHoje++; }
      }
    }
    return resumo;
  } finally {
    _emAndamento.delete(chave);
  }
}

module.exports = { rodada };
