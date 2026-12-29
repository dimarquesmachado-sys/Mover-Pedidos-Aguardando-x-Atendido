'use strict';
// ════════════════════════════════════════════════════════════════════════════════
//  SHOPEE ADS — código ÚNICO, usado por todas as empresas (14/08/2026)
// ════════════════════════════════════════════════════════════════════════════════
//  Por que este arquivo existe: até aqui cada empresa tinha sua CÓPIA do módulo da
//  Shopee, então toda descoberta precisava ser aplicada 3 vezes — e foi assim que
//  nasceram os "consertei na AMB e esqueci na Girassol" desta semana. Aqui a lógica
//  mora UMA vez; cada empresa entra só como parâmetro (o `ctx`).
//
//  O QUE FOI MEDIDO E ESTÁ EMBUTIDO AQUI (AMB, 13-14/08):
//   · o gasto vem de /api/v2/ads/get_all_cpc_ads_daily_performance, UMA linha por dia,
//     datas em DD-MM-AAAA (formato da Shopee), campo `expense`;
//   · CONSUMO ≠ CUSTO: parte do consumo sai de "Free Ads Credit" (brinde) e de recarga
//     com bônus de 10%. O desembolso real aparece na CARTEIRA como `SPM_DEDUCT` — que já
//     é contado no sai_do_bolso. Por isso ads entra como INFORMATIVO, nunca como custo;
//   · a régua é a MESMA do painel da Shopee (e do Jodda): vendas/pedidos/ROAS usam o
//     AMPLO (broad = qualquer produto comprado após o clique). Conferido com julho:
//     ROAS 9,07 · ACOS 11,02% · CAC 16,67 · CTR 1,87% — os quatro batem;
//   · o domínio de ads tem limite de chamadas: cada janela é re-tentada.
//
//  ctx = { CACHE_DIR, readJson, writeJson, pedirAoSync, path }
/* 28/12/2026 (auditoria do Codex, A107): o que a Shopee não disse é null, e nunca zero. Um dia que voltava sem o gasto virava "R$ 0,00 de Ads"
   por cima dos R$ 30 já lidos, com o retorno das vendas daquele dia. Agora: sem o gasto, o dia fica como estava (`relido_sem_gasto`), e o que nunca
   foi lido continua sem leitura; outro campo que faltar fica com o que havia, ou null — e sai da conta que depende dele. */
const _lido = v => (v === null || v === undefined || v === '' || typeof v === 'boolean' || !isFinite(Number(v)) ? null : Math.round(Number(v) * 100) / 100);
const arqAds = ctx => ctx.path.join(ctx.CACHE_DIR, '_shopee_ads.json');

/* o nome nosso → o da Shopee */
const CAMPOS = { impressoes: 'impression', cliques: 'clicks', pedidos_diretos: 'direct_order', gmv_direto: 'direct_gmv', roas_direto: 'direct_roas',
  pedidos_amplos: 'broad_order', gmv_amplo: 'broad_gmv', roas_amplo: 'broad_roas', itens_diretos: 'direct_item_sold', itens_amplos: 'broad_item_sold' };

/* (A102, 26/12) sem escolher a loja: o que volta é gravado no arquivo do `ctx`, então quem pergunta é sempre o pedido da empresa dele */
async function coletarAds(ctx, dias) {
  const total = Math.min(365, Math.max(1, Number(dias) || 30));
  const arq = ctx.readJson(arqAds(ctx), { dias: {}, atualizado: null });
  arq.dias = arq.dias || {};
  const ddmm = d => String(d.getUTCDate()).padStart(2, '0') + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + d.getUTCFullYear();
  const iso = d => d.toISOString().slice(0, 10);
  let novos = 0, vistos = 0, semGasto = 0, janelas = 0, erro = null, limiteApi = null;
  const hoje = new Date();
  for (let off = 0; off < total; off += 30) {
    const fim = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), hoje.getUTCDate() - off));
    const ini = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), hoje.getUTCDate() - Math.min(total, off + 29)));
    janelas++;
    let resp = null, motivo = '';
    for (let tent = 1; tent <= 4 && !Array.isArray(resp); tent++) {
      if (tent > 1) await new Promise(r => setTimeout(r, 4000 * (tent - 1)));
      const r = await ctx.pedirAoSync('shopee-raw', { caminho: '/api/v2/ads/get_all_cpc_ads_daily_performance', q: 'start_date=' + ddmm(ini) + '&end_date=' + ddmm(fim) });
      const cru = (r && r.dados && r.dados.resposta) || null;
      resp = cru && cru.response;
      if (!Array.isArray(resp)) { motivo = (cru && (cru.error || cru.message)) || (r && r.erro) || ('HTTP ' + ((r && r.status) || '?')); resp = null; }
    }
    if (!Array.isArray(resp)) {
      // 14/08 — MEDIDO na Girassol pedindo 226 dias: a Shopee recusa relatório de ads mais
      // antigo que ~180 dias com `ads.performance.error_date_too_old`. Isso é LIMITE DA API,
      // não falha nossa: registrar como erro fazia a etapa noturna reprovar sem motivo e
      // sugeria que faltava dado recuperável. Janelas mais antigas nem são tentadas.
      if (/date_too_old/i.test(String(motivo))) {
        limiteApi = limiteApi || ('a Shopee não fornece relatório de ads anterior a ' + iso(ini) + ' (limite ~180 dias) — histórico mais antigo só pelo painel');
        break;
      }
      erro = erro || ('janela ' + iso(ini) + '..' + iso(fim) + ': ' + String(motivo).slice(0, 160));
      continue;
    }
    for (const l of resp) {
      if (!l || !l.date) continue;
      const p = String(l.date).split('-');            // DD-MM-AAAA → AAAA-MM-DD
      if (p.length !== 3) continue;
      const dia = p[2] + '-' + p[1] + '-' + p[0];
      const antes = arq.dias[dia], gasto = _lido(l.expense);
      if (gasto === null) { if (dia < iso(hoje)) semGasto++;   /* o dia de hoje ainda está andando */
        if (antes) antes.relido_sem_gasto = iso(new Date()); continue; }
      vistos++;
      if (antes === undefined) novos++;
      const novo = { dia, gasto };
      for (const [nosso, dela] of Object.entries(CAMPOS)) { const v = _lido(l[dela]); novo[nosso] = v !== null ? v : antes && antes[nosso] !== undefined ? antes[nosso] : null; }
      arq.dias[dia] = novo;
    }
    await new Promise(r => setTimeout(r, 400));
  }
  if (semGasto && !erro) erro = 'a Shopee respondeu ' + semGasto + ' dia(s) sem o gasto (ficam com o último número lido, ou sem leitura)';
  arq.atualizado = new Date().toISOString();
  ctx.writeJson(arqAds(ctx), arq);
  return { ok: !erro || vistos > 0, dias_pedidos: total, janelas, dias_vistos: vistos, dias_novos: novos, dias_sem_gasto: semGasto, erro, limite_da_api: limiteApi };
}

// resumo do período, na régua do painel da Shopee
function resumoAds(ctx, de, ate) {
  const ads = ctx.readJson(arqAds(ctx), { dias: {} }).dias || {}, r2 = v => Math.round(v * 100) / 100;
  /* o dia sem o gasto não foi lido: nem o gasto nem as vendas dele entram */
  const dias = Object.values(ads).filter(d => d && String(d.dia || '') >= de && String(d.dia || '') <= ate && _lido(d.gasto) !== null);
  const soma = (l, k) => r2(l.reduce((s, d) => s + (_lido(d[k]) || 0), 0));
  /* cada conta só com os dias que têm as duas pontas; sem nenhum, ela não existe */
  const razao = (cima, baixo, vezes) => { const l = dias.filter(d => _lido(d[cima]) !== null && _lido(d[baixo]) !== null), b = soma(l, baixo); return b > 0 ? r2(soma(l, cima) / b * (vezes || 1)) : null; };
  const total = k => (dias.length && dias.every(d => _lido(d[k]) === null) ? null : soma(dias, k));
  const gasto = soma(dias, 'gasto'), gmvAmplo = total('gmv_amplo'), gmvDireto = total('gmv_direto'), pedidos = total('pedidos_amplos'), roas = razao('gmv_amplo', 'gasto');
  return {
    consumo: gasto, gasto, dias: dias.length, cliques: total('cliques'), impressoes: total('impressoes'),
    ctr: razao('cliques', 'impressoes', 100),
    vendas: gmvAmplo, pedidos, roas, acos: razao('gasto', 'gmv_amplo', 100), cac: razao('gasto', 'pedidos_amplos'),
    gmv_amplo: gmvAmplo, pedidos_amplos: pedidos, roas_amplo: roas,
    gmv_direto: gmvDireto, roas_direto: razao('gmv_direto', 'gasto'),
    /* a cobertura: o dia que ficou com o número de uma leitura anterior, e o que tem gasto mas não tem as vendas */
    dias_com_numero_antigo: dias.filter(d => d.relido_sem_gasto).length, dias_sem_as_vendas: dias.filter(d => _lido(d.gmv_amplo) === null).length,
    entra_no_sai_do_bolso: false,
    nota: 'consumo de credito; o desembolso real aparece na carteira como SPM_DEDUCT (ja contado). Free Ads Credit e bonus de recarga nao sao custo',
    atualizado: ctx.readJson(arqAds(ctx), {}).atualizado || null
  };
}

module.exports = { coletarAds, resumoAds };
