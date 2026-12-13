'use strict';
// ════════════════════════════════════════════════════════════════════════════════
//  DEVOLUÇÕES DO MERCADO LIVRE — código ÚNICO (14/08/2026)
// ════════════════════════════════════════════════════════════════════════════════
//  Espelha o que a Shopee já tinha: qual produto voltou, por quê, quanto e com que
//  status. Hoje o dashboard só mostrava o AGREGADO do faturamento ("Devoluções R$ X"),
//  sem dizer de onde veio.
//
//  O QUE A SONDA MOSTROU (Girassol, 14/08 — dado real, não suposição):
//   · /post-purchase/v1/claims/search traz TUDO misturado: `returns` (devolução de
//     verdade), `mediations` (reclamação sem devolução), `cancel_purchase` e
//     `cancel_sale` (cancelamentos). Dos 12 abertos, só 5 eram returns — somar tudo
//     como devolução inflaria o número. Por isso o filtro por `type` é obrigatório.
//   · /post-purchase/v2/claims/{id}/returns dá o pedido, o item (MLB + variação), a
//     QUANTIDADE devolvida vs comprada, o status do retorno e se o dinheiro está retido.
//     Quando não há devolução associada responde 404 — é resposta normal, não erro.
//   · /post-purchase/v1/claims/{id}/charges/return-cost veio ZERO nos casos abertos;
//     o custo real segue vindo do faturamento do ML (que o painel já desconta).
//   · NÃO vem SKU: vem item_id/variation_id. O SKU sai do NOSSO histórico pelo order_id.
//
//  13/12 (Codex, revisão de 13/12, 6.1 — "o coletor usa o 1º item da compra × a quantidade comprada") A REGRA 2 DO DETALHE.
//   Antes: o SKU e o valor vinham do PRIMEIRO item do pedido, e o valor era preço × quantidade COMPRADA. Comprou 3 × R$ 100
//   e voltou 1: somava R$ 300 (o Devoluções, R$ 100). Comprou A (R$ 10) e B (R$ 100) e voltou a B: atribuía R$ 10 à A.
//   Agora: cada linha do retorno (`orders[]`: pedido, anúncio, variação, quantidade devolvida) casa com o item DO PEDIDO
//   pelo anúncio (MLB) e pela variação, e vale preço unitário × quantidade DEVOLVIDA (`itens[]`). O que não dá pra casar,
//   ou não tem a quantidade, fica SEM VALOR (número errado é pior que ausente) — e o resumo diz quantas são (`sem_valor`).
//   · O que já estava guardado pela regra antiga é REFEITO SOZINHO nas coletas seguintes (até 120 por coleta), guardando o
//     valor de antes (`valor_antes`); a resposta da coleta soma o antes e o depois do que refez (`recalculo`), e o resumo
//     conta o que ainda falta (`na_regra_antiga` — enquanto falta, esses seguem com o valor de antes, e a tela avisa).
//   · A leitura que FALHA (rede, 5xx) não carimba mais o detalhe como feito (antes carimbava, e a devolução ficava com
//     valor zero pra sempre): o registro fica como estava e a coleta seguinte tenta de novo — quem falhou menos vezes
//     vai na frente, pra uma devolução que nunca responde não tomar a vez das novas.
//   · A coleta entrou na rotina da madrugada (lib/checkout/noturna-empresa): só rodava quando alguém abria a URL. Lá ela
//     detalha até 400 por noite (`opts.lote`); pela rota, 120.
//
//  ctx = { CACHE_DIR, path, readJson, writeJson, token (string), skuDoPedido? }
const _num = v => { const n = Number(v); return isFinite(n) ? Math.round(n * 100) / 100 : 0; };
const arqDev = ctx => ctx.path.join(ctx.CACHE_DIR, '_ml_devolucoes.json');
const TIPOS_DEVOLUCAO = ['returns'];   // `mediations`/`cancel_*` NÃO são devolução

// 14/08 — textos conferidos pelo Diego na tela do ML, um pedido de cada vez.
const MOTIVO_ML = {
  PDD9939: 'arrependimento (produto OK, comprador não quis mais)',
  PDD9941: 'produto com problema',        // único caso com custo de retorno cobrado (R$ 34,08)
  PDD9925: 'outro motivo'
};
// ★ Status que NÃO são prejuízo — o ML devolveu o dinheiro PRA LOJA:
//   expired   = "o comprador não enviou o produto, cancelamos a devolução e te devolvemos o dinheiro"
//   cancelled = "o comprador cancelou a devolução que tinha pedido, liberamos o valor desta venda"
const STATUS_SEM_EFEITO = ['expired', 'cancelled'];

const REGRA = 2;              // a regra do detalhe (acima) — o registro detalhado por ela leva `regra: 2`
const _qtd = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : null; };
const _c2 = v => Math.round(v * 100) / 100;
const SEM_SKU = '(sem SKU no anúncio)';   // o item que voltou tem valor, mas o anúncio não tem SKU: entra no total, nesta linha

// O item DO PEDIDO que é o da linha do retorno: pelo anúncio (MLB) e pela variação. A linha sem anúncio só casa com o
// pedido de um item só; a linha com variação que o pedido não tem NÃO casa (seria outro produto do mesmo anúncio).
function itemDoPedido(pedido, linha) {
  const itens = (pedido && Array.isArray(pedido.order_items) ? pedido.order_items : []).filter(x => x && x.item);
  const anuncio = linha && linha.item_id != null ? String(linha.item_id) : '';
  const variacao = linha && linha.variation_id != null ? String(linha.variation_id) : '';
  if (!anuncio) return itens.length === 1 ? itens[0] : null;
  const doAnuncio = itens.filter(x => String(x.item.id) === anuncio);
  if (variacao) {
    const exato = doAnuncio.filter(x => x.item.variation_id != null && String(x.item.variation_id) === variacao);
    if (exato.length) return exato.length === 1 ? exato[0] : null;
    return doAnuncio.length === 1 && doAnuncio[0].item.variation_id == null ? doAnuncio[0] : null;   // o pedido não diz a variação: vale o único do anúncio
  }
  return doAnuncio.length === 1 ? doAnuncio[0] : null;
}

// As linhas do retorno viram os ITENS da devolução: { order_id, item_id, variacao_id, qtd_devolvida, qtd_comprada, sku,
// nome, preco_unitario, valor } — `valor` = preço unitário × quantidade DEVOLVIDA; null quando falta um dos dois.
function itensDaDevolucao(linhas, pedidos, orderIdDaReclamacao) {
  const base = linhas.length ? linhas : [{ order_id: orderIdDaReclamacao }];   // o retorno sem as linhas: o pedido da reclamação, se for de um item só
  return base.map((o) => {
    const oid = o.order_id != null && o.order_id !== '' ? String(o.order_id) : String(orderIdDaReclamacao || '');
    const it = itemDoPedido(pedidos[oid], o);
    const comprada = _qtd(o.total_quantity) || (it ? _qtd(it.quantity) : null);
    let devolvida = _qtd(o.return_quantity);
    if (devolvida == null && comprada === 1) devolvida = 1;                                      // comprou uma: voltou uma
    if (devolvida != null && comprada != null && devolvida > comprada) devolvida = comprada;     // não volta mais do que comprou
    const preco = it && it.unit_price != null && Number.isFinite(Number(it.unit_price)) ? _num(it.unit_price) : null;
    return {
      order_id: oid || null,
      item_id: o.item_id != null ? String(o.item_id) : (it ? String(it.item.id) : null),
      variacao_id: o.variation_id != null ? String(o.variation_id) : (it && it.item.variation_id != null ? String(it.item.variation_id) : null),
      qtd_devolvida: devolvida, qtd_comprada: comprada,
      sku: it ? (it.item.seller_sku || it.item.seller_custom_field || null) : null,
      nome: it ? (it.item.title || null) : null,
      preco_unitario: preco,
      valor: preco != null && devolvida != null ? _c2(preco * devolvida) : null
    };
  });
}

async function coletarDevolucoesML(ctx, dias, opts) {
  const total = Math.min(365, Math.max(1, Number(dias) || 60));
  const limite = Date.now() - total * 86400000;
  const H = { headers: { Authorization: 'Bearer ' + ctx.token } };
  const arq = ctx.readJson(arqDev(ctx), { devolucoes: {}, atualizado: null, ok_em: null });
  arq.devolucoes = arq.devolucoes || {};
  // 14/08 — o detalhe (SKU/valor/custo) só é buscado de quem ainda não tem, pra não repetir
  // chamada à toa. Quando a REGRA muda (foi o caso: SKU passou a vir do pedido do ML),
  // `?refazer=1` limpa o marcador e reprocessa os que já estavam guardados.
  const refazer = Boolean(opts && opts.refazer);
  let reprocessados = 0;
  if (refazer) {
    /* (13/12) marca em vez de apagar o carimbo: o detalhe refeito ainda sabe se o registro era da regra antiga */
    for (const d of Object.values(arq.devolucoes)) { if (d && d.detalhe_em) { d.refazer = true; reprocessados++; } }
  }
  let vistas = 0, novas = 0, comRetorno = 0, erro = null;
  const recalculo = { refeitas: 0, valor_antes: 0, valor_depois: 0, ficaram_sem_valor: 0 };

  let sellerId = null;
  try {
    const rm = await fetch('https://api.mercadolibre.com/users/me', H);
    const dm = await rm.json().catch(() => null);
    if (rm.ok && dm && dm.id) sellerId = dm.id;
  } catch (e) {}
  if (!sellerId) return { ok: false, erro: 'não consegui identificar o vendedor (/users/me)' };

  const base = 'players.user_id=' + sellerId + '&players.role=respondent&sort=date_created:desc&limit=50';
  for (const st of ['opened', 'closed']) {
    let parar = false;
    for (let off = 0; off < 2000 && !parar; off += 50) {
      let dc = null;
      try {
        const rc = await fetch('https://api.mercadolibre.com/post-purchase/v1/claims/search?' + base + '&status=' + st + '&offset=' + off, H);
        dc = rc.ok ? await rc.json().catch(() => null) : null;
        if (!rc.ok) {
          // 14/08 — 403 aqui é SEMPRE permissão do app, não erro de código: a Girassol passou
          // por isso em julho. O ML embute o id do app no token (APP_USR-{app_id}-…), então a
          // resposta diz QUAL app precisa da permissão — senão vira caça ao tesouro no painel.
          if (rc.status === 403) {
            // 14/08 — na AMB o 403 persistiu MESMO com "Venda e envios" em leitura+escrita e
            // token reconsentido (a pesca de tarifas passou a funcionar com o mesmo token).
            // Então parei de adivinhar qual permissão falta: o corpo da resposta do ML diz o
            // motivo exato ("scope", "not allowed", "invalid_token"…). Ele vai junto no erro.
            const appId = (String(ctx.token || '').match(/APP_USR-(\d+)-/) || [])[1] || 'não identificado';
            let corpo = '';
            try { corpo = JSON.stringify(await rc.json()).slice(0, 300); }
            catch (e) { try { corpo = (await rc.text()).slice(0, 300); } catch (e2) { corpo = '(sem corpo)'; } }
            erro = 'HTTP 403 em claims/search · app ' + appId + ' · vendedor ' + sellerId +
                   ' · resposta do ML: ' + corpo +
                   ' — se falar em escopo/permissão, habilite TODAS as permissões funcionais em Leitura+escrita no painel do app e reconsinta; ' +
                   'se falar em token, o problema é o token, não a permissão.';
            break;
          }
          erro = erro || ('claims/search ' + st + ': HTTP ' + rc.status);
          break;
        }
      } catch (e) { erro = erro || ('claims/search ' + st + ': ' + String(e.message || e).slice(0, 120)); break; }
      const lista = (dc && dc.data) || [];
      if (!lista.length) break;
      for (const c of lista) {
        const dt = Date.parse(c && c.date_created);
        if (isFinite(dt) && dt < limite) { parar = true; continue; }   // ordenado por data desc
        if (!c || TIPOS_DEVOLUCAO.indexOf(String(c.type || '')) < 0) continue;   // só devolução de verdade
        vistas++;
        const id = String(c.id);
        const reg = arq.devolucoes[id] || {};
        if (!arq.devolucoes[id]) novas++;
        reg.claim_id = id;
        reg.order_id = String(c.resource_id || '');
        reg.status = c.status || null;
        reg.etapa = c.stage || null;
        reg.motivo = c.reason_id || null;
        reg.quantidade_tipo = c.quantity_type || null;
        reg.criado_em = c.date_created || null;
        reg.atualizado_em = c.last_updated || null;
        reg.resolucao = (c.resolution && c.resolution.reason) || null;
        reg.beneficiado = (c.resolution && c.resolution.benefited) || null;
        arq.devolucoes[id] = reg;
      }
      if (lista.length < 50) break;
      await new Promise(r => setTimeout(r, 250));
    }
  }

  // o detalhe (o pesado: 1 leitura do retorno + 1 de cada pedido + 1 do custo, por devolução) — de quem ainda não tem, de
  // quem foi pedido pra refazer, e (13/12) de quem foi detalhado pela regra ANTIGA: esses são refeitos sozinhos
  const falta = d => d && (!d.detalhe_em || d.regra !== REGRA || d.refazer === true);
  /* quantas por coleta: 120 (a rota aberta na mão: responde em ~1 min); a madrugada pede mais (`opts.lote`, até 400) — é
     ela que refaz o que estava guardado pela regra antiga, e à noite cabe; o `refazer` vai no teto */
  const porColeta = refazer ? 400 : Math.min(400, Math.max(1, Math.floor(Number(opts && opts.lote)) || 120));
  const pendentes = Object.values(arq.devolucoes).filter(falta)
    .sort((a, b) => (Number(a.detalhe_tentativas) || 0) - (Number(b.detalhe_tentativas) || 0))   // (quem falhou menos vai na frente)
    .slice(0, porColeta);
  let detalhesFalharam = 0;                                                          // (13/12 Codex) leituras do detalhe que FALHARAM — não é "esperando o lote"
  for (const d of pendentes) {
    const antiga = Boolean(d.detalhe_em) && d.regra !== REGRA;                      // detalhada pela regra de antes: vou comparar
    const valorDeAntes = antiga && typeof d.valor_item === 'number' && isFinite(d.valor_item) ? d.valor_item : null;
    let falhou = false, semRetorno = false, linhas = null;
    // 1) o retorno: as linhas (pedido, anúncio, variação, quantidade devolvida × comprada), o status e o dinheiro
    try {
      const r1 = await fetch('https://api.mercadolibre.com/post-purchase/v2/claims/' + d.claim_id + '/returns', H);
      if (r1.status === 404) semRetorno = true;                         // resposta normal: reclamação sem devolução
      else if (r1.ok) {
        const j1 = await r1.json().catch(() => null);
        if (!j1 || typeof j1 !== 'object') falhou = true;
        else {
          linhas = (Array.isArray(j1.orders) ? j1.orders : []).filter(o => o && typeof o === 'object');
          d.status_retorno = j1.status || null;                         // label_generated, shipped…
          d.dinheiro = j1.status_money || null;                         // retained = ainda não devolvido
          d.tipo_retorno = j1.subtype || null;                          // return_total / parcial
          comRetorno++;
        }
      } else falhou = true;                                             // 5xx, 429…: não é resposta — tenta de novo depois
    } catch (e) { falhou = true; }
    // 2) os pedidos das linhas — o da reclamação primeiro (é dele o pack_id e o status).
    // 14/08 — MEDIDO: casar pelo histórico achou só 2 de 39. Motivo: a reclamação traz o ORDER id (2000017…) e o
    // histórico às vezes guarda o PACK (2000014…). O próprio pedido do ML resolve os dois problemas de uma vez — traz
    // `seller_sku`, título, preço e o pack_id. É também o que o Diego determinou: dado do marketplace, não de terceiro.
    const idsPedidos = [];
    if (d.order_id) idsPedidos.push(String(d.order_id));
    for (const o of (linhas || [])) { const id = o.order_id != null && o.order_id !== '' ? String(o.order_id) : ''; if (id && idsPedidos.indexOf(id) < 0) idsPedidos.push(id); }
    if (!d.order_id && idsPedidos.length) d.order_id = idsPedidos[0];
    const pedidos = {};
    for (const id of idsPedidos) {
      try {
        const ro = await fetch('https://api.mercadolibre.com/orders/' + id, H);
        if (ro.ok) { const jo = await ro.json().catch(() => null); if (jo && typeof jo === 'object') pedidos[id] = jo; else falhou = true; }
        else if (ro.status !== 404) falhou = true;                      // 404: o pedido não existe pra esta conta — repetir não muda
      } catch (e) { falhou = true; }
    }
    const principal = pedidos[String(d.order_id || '')] || null;
    if (principal && principal.pack_id) d.pack_id = String(principal.pack_id);
    if (principal && principal.status) d.status_pedido = principal.status;
    // 3) o custo de retorno (veio zero nos casos abertos — ver o cabeçalho)
    try {
      const r2 = await fetch('https://api.mercadolibre.com/post-purchase/v1/claims/' + d.claim_id + '/charges/return-cost', H);
      if (r2.ok) { const j2 = await r2.json().catch(() => null); d.custo_retorno = _num(j2 && j2.amount); }
    } catch (e) {}
    // 4) dá por detalhado — menos quando uma leitura FALHOU: aí o registro fica como estava (com o valor que tinha) e a
    //    próxima coleta tenta de novo
    if (falhou) { d.detalhe_tentativas = (Number(d.detalhe_tentativas) || 0) + 1; detalhesFalharam++; }
    else {
      if (semRetorno) { d.sem_retorno = true; d.itens = []; }
      else { delete d.sem_retorno; d.itens = itensDaDevolucao(linhas, pedidos, d.order_id); }
      // os campos de sempre (a lista dos maiores, e quem lê o arquivo): o 1º item, e as quantidades e o valor SOMADOS —
      // e só quando TODOS os itens têm (um item sem valor deixa a devolução sem valor: não é número pela metade)
      const p0 = d.itens[0] || null;
      const soma = k => (d.itens.length && d.itens.every(x => x[k] != null) ? _c2(d.itens.reduce((a, x) => a + x[k], 0)) : null);
      d.item_id = p0 ? p0.item_id : null; d.variacao_id = p0 ? p0.variacao_id : null;
      d.sku = p0 ? p0.sku : null; d.nome = p0 ? p0.nome : null; d.preco_unitario = p0 ? p0.preco_unitario : null;
      d.qtd_devolvida = soma('qtd_devolvida'); d.qtd_comprada = soma('qtd_comprada');
      d.valor_item = soma('valor');
      if (antiga) {
        d.valor_antes = valorDeAntes;                                              // o valor pela regra de antes — fica guardado
        recalculo.refeitas++;
        // o antes e o depois só do que ENTRA no total do painel (a reclamação sem devolução e a devolução expirada ou
        // cancelada nunca entraram): é a comparação do número que o dono via com o que passa a ver
        if (!semRetorno && STATUS_SEM_EFEITO.indexOf(String(d.status_retorno || d.status || '').toLowerCase()) < 0) {
          recalculo.valor_antes = _c2(recalculo.valor_antes + (valorDeAntes || 0));
          // o depois é o que o painel mostra: cada item COM valor entra sozinho (a devolução com um item sem valor não vira zero)
          recalculo.valor_depois = _c2(recalculo.valor_depois + d.itens.reduce((a, x) => a + (x.valor != null ? x.valor : 0), 0));
          if (d.valor_item == null) recalculo.ficaram_sem_valor++;
        }
      }
      d.regra = REGRA;
      d.detalhe_em = new Date().toISOString();
      delete d.refazer; delete d.detalhe_tentativas;
    }
    await new Promise(r => setTimeout(r, 200));
  }
  // (13/12 Codex) se TODO detalhe tentado falhou (5xx, 429, token), a coleta não está ok: não avança o `ok_em` nem passa como
  // sucesso na madrugada. Falha parcial vai no resultado e no texto, sem travar o resto.
  if (!erro && pendentes.length && detalhesFalharam === pendentes.length) erro = 'todas as ' + detalhesFalharam + ' leituras de detalhe falharam (retorno/pedido)';
  const aindaAntigas = Object.values(arq.devolucoes).filter(d => d && d.detalhe_em && d.regra !== REGRA).length;
  const aindaSemDetalhe = Object.values(arq.devolucoes).filter(falta).length;

  arq.atualizado = new Date().toISOString();
  if (!erro) arq.ok_em = arq.atualizado;
  ctx.writeJson(arqDev(ctx), arq);
  return { ok: !erro, dias_pedidos: total, vistas, novas, reprocessados, com_retorno: comRetorno, detalhados_agora: pendentes.length, detalhes_falharam: detalhesFalharam, guardadas: Object.keys(arq.devolucoes).length,
    /* (13/12) o que esta coleta refez da regra antiga — o antes e o depois —, e o que ainda falta */
    recalculo, na_regra_antiga: aindaAntigas, sem_detalhe: aindaSemDetalhe, erro };
}

// O texto da coleta pro resumo da madrugada (lib/checkout/noturna-empresa): o que viu, o que detalhou — e, do que refez
// da regra antiga, o antes e o depois.
function textoDaColeta(r) {
  if (!r) return 'sem resposta';
  const brl = v => 'R$ ' + (Number(v) || 0).toFixed(2).replace('.', ',');
  let t = (r.novas || 0) + ' novas de ' + (r.vistas || 0) + ' vistas · ' + (r.detalhados_agora || 0) + ' detalhadas · ' + (r.guardadas || 0) + ' no total';
  if (r.detalhes_falharam) t += ' · ' + r.detalhes_falharam + ' leituras de detalhe FALHARAM (tenta de novo na próxima)';
  const rc = r.recalculo;
  if (rc && rc.refeitas) t += ' · ' + rc.refeitas + ' refeitas da regra antiga: ' + brl(rc.valor_antes) + ' → ' + brl(rc.valor_depois) + (rc.ficaram_sem_valor ? ' (' + rc.ficaram_sem_valor + ' sem valor)' : '');
  if (r.na_regra_antiga) t += ' · ' + r.na_regra_antiga + ' ainda na regra antiga';
  return t;
}

// resumo do período — o SKU e o valor vêm do pedido NO ML, por item (regra 2); o histórico só entra pro que ainda não tem o detalhe novo
async function resumoDevolucoesML(ctx, de, ate) {
  const arq = ctx.readJson(arqDev(ctx), { devolucoes: {} });
  const dev = arq.devolucoes || {};
  const ini = Date.parse(de + 'T00:00:00-03:00'), fim = Date.parse(ate + 'T23:59:59-03:00');
  const porMotivo = {}, porSku = {}, porStatus = {};
  // 14/08 — MEDIDO na 1ª rodada: casar o pedido só com o cache dos bipados deixou `valor: 0`
  // em tudo e `sku: null` em 7 de 20 — o cache guarda ~7 dias e a devolução de julho já saiu
  // dele. O histórico (Supabase) tem SKU e valor de TUDO; é dele que a informação vem agora,
  // com o cache como atalho pros pedidos recentes.
  // (13/12) só de quem ainda precisa dele: a devolução DO PERÍODO que não tem o detalhe da regra nova nem o SKU do
  // pedido (antes perguntava de todas as guardadas, a cada abertura do painel)
  const noPeriodo = d => { const t = Date.parse(d && d.criado_em); return isFinite(t) && t >= ini && t <= fim; };
  const doHistorico = (typeof ctx.buscarNoHistorico === 'function')
    ? await ctx.buscarNoHistorico(Object.values(dev).filter(d => noPeriodo(d) && d.regra !== REGRA && !d.sku).map(d => d.order_id).filter(Boolean))
    : {};
  let qtd = 0, custo = 0, semRetorno = 0, aindaRetido = 0, semEfeito = 0, valorTotal = 0, semValor = 0, naRegraAntiga = 0;
  const lista = [];
  for (const d of Object.values(dev)) {
    if (!noPeriodo(d)) continue;
    if (d.sem_retorno) { semRetorno++; continue; }
    const st = String(d.status_retorno || d.status || '').toLowerCase();
    porStatus[st || '?'] = (porStatus[st || '?'] || 0) + 1;
    if (STATUS_SEM_EFEITO.indexOf(st) >= 0) { semEfeito++; continue; }   // ML devolveu o dinheiro pra loja
    qtd++;
    custo = Math.round((custo + _num(d.custo_retorno)) * 100) / 100;
    const motTxt = MOTIVO_ML[d.motivo] || d.motivo || 'sem motivo';
    porMotivo[motTxt] = (porMotivo[motTxt] || 0) + 1;
    if (String(d.dinheiro || '') === 'retained') aindaRetido++;
    // 14/08 (regra do Diego): a fonte é o MARKETPLACE. Bipe é evento de operação, não fonte
    // de dado — o fallback que lia o cache do checkout saiu daqui. Ordem: pedido no ML
    // (seller_sku, título, preço) → histórico (que também nasce do marketplace, pelo order ou
    // pelo pack). Sem cache de conferência no meio.
    let sku = null;
    if (d.regra === REGRA) {
      // 13/12 (Codex 6.1) — a regra nova: por ITEM. Cada item que voltou entra no SKU DELE, com preço unitário ×
      // quantidade DEVOLVIDA. O item sem valor (não casou com o pedido, ou sem a quantidade) fica fora do total — e a
      // devolução é contada em `sem_valor`, pra tela dizer. O total é a soma do que entrou por SKU: os dois batem.
      const itens = Array.isArray(d.itens) ? d.itens : [];
      if (!itens.length || itens.some(x => x.valor == null)) semValor++;
      itens.forEach((x, i) => {
        if (x.valor == null && !x.sku) return;
        const chave = x.sku || SEM_SKU;
        porSku[chave] = porSku[chave] || { sku: chave, nome: x.sku ? (x.nome || null) : null, qtd: 0, valor: 0, custo_retorno: 0 };
        if (x.qtd_devolvida != null) porSku[chave].qtd += x.qtd_devolvida;
        if (x.valor != null) { porSku[chave].valor = _c2(porSku[chave].valor + x.valor); valorTotal = _c2(valorTotal + x.valor); }
        if (i === 0) porSku[chave].custo_retorno = _c2(porSku[chave].custo_retorno + _num(d.custo_retorno));   // o custo é da devolução: no 1º item
      });
      sku = (itens[0] && itens[0].sku) || null;
    } else {
      // ainda pela conta de antes (o 1º item × a quantidade comprada), ou sem detalhe nenhum: segue como era até a
      // coleta refazer — e é contada, pra tela avisar que o total ainda tem valor da regra antiga
      naRegraAntiga++;
      const info = (d.sku ? { sku: d.sku, nome: d.nome || null, valor: d.valor_item || 0 } : null)
        || (doHistorico && doHistorico[String(d.order_id || '')])
        || (doHistorico && d.pack_id && doHistorico[String(d.pack_id)]);
      sku = (info && info.sku) || null;
      if (sku) {
        porSku[sku] = porSku[sku] || { sku, nome: (info && info.nome) || null, qtd: 0, valor: 0, custo_retorno: 0 };
        porSku[sku].qtd += d.qtd_devolvida || 1;
        porSku[sku].valor = Math.round((porSku[sku].valor + ((info && info.valor) || 0)) * 100) / 100;
        valorTotal = Math.round((valorTotal + ((info && info.valor) || 0)) * 100) / 100;
        porSku[sku].custo_retorno = Math.round((porSku[sku].custo_retorno + _num(d.custo_retorno)) * 100) / 100;
      }
    }
    lista.push({ claim_id: d.claim_id, order_id: d.order_id, sku, motivo: d.motivo || null,
      qtd_devolvida: d.qtd_devolvida || null, qtd_comprada: d.qtd_comprada || null,
      status: d.status_retorno || d.status || null, dinheiro: d.dinheiro || null,
      custo_retorno: _num(d.custo_retorno), criado_em: d.criado_em || null });
  }
  // (13/12) a lista por SKU vai até 30 — e o que passa disso vai SOMADO em `demais_skus`: a soma do detalhamento bate
  // com o total (antes o corte sumia com o resto sem dizer)
  const todosSkus = Object.values(porSku).sort((a, b) => (b.qtd - a.qtd) || (b.valor - a.valor));
  const resto = todosSkus.slice(30);
  return {
    quantidade: qtd, custo_retorno_informado: custo,
    valor_devolvido: Math.round(valorTotal * 100) / 100,
    nao_concretizadas: semEfeito,
    ainda_com_dinheiro_retido: aindaRetido,
    reclamacoes_sem_devolucao: semRetorno,
    /* (13/12) devoluções com algum item SEM VALOR (fora do total), e as que ainda estão pela conta de antes */
    sem_valor: semValor, na_regra_antiga: naRegraAntiga,
    por_motivo: porMotivo, por_status: porStatus,
    por_sku: todosSkus.slice(0, 30),
    demais_skus: { skus: resto.length, qtd: resto.reduce((a, x) => a + x.qtd, 0), valor: _c2(resto.reduce((a, x) => a + x.valor, 0)) },
    maiores: lista.sort((a, b) => (b.custo_retorno - a.custo_retorno) || 0).slice(0, 20),
    nota: 'SKU/valor vem do PROPRIO pedido no ML, POR ITEM: o item que voltou, no preco unitario x a quantidade DEVOLVIDA. O custo real segue vindo do faturamento: em arrependimento com produto OK o ML nao cobra retorno do vendedor (por isso quase tudo zero). Devolucao expirada/cancelada NAO entra no total — o ML liberou o dinheiro de volta.',
    atualizado: arq.atualizado || null, coleta_ok_em: arq.ok_em || null
  };
}

module.exports = { coletarDevolucoesML, resumoDevolucoesML, textoDaColeta, itemDoPedido, itensDaDevolucao, REGRA, SEM_SKU };
