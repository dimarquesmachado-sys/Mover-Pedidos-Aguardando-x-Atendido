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
//     valor zero pra sempre): o valor, os itens e o carimbo ficam como estavam e a coleta seguinte tenta de novo — quem
//     falhou menos vezes vai na frente, pra uma devolução que nunca responde não tomar a vez das novas.
//   · (Codex #1284) E A COLETA DIZ QUE FALHOU: `detalhes_falharam` (quantas devoluções ficaram sem o detalhe por leitura que
//     falhou NESTA coleta — diferente de `na_fila`, as que só esperam a vez pelo teto do lote), o `erro` com a 1ª delas, o
//     `ok: false` e o `ok_em` parado (a etapa da madrugada reprova e o aviso de "desatualizado" do painel não é zerado —
//     antes, com o ML devolvendo 500 em todas, a coleta saía como boa). `detalhados_agora` conta só o que detalhou de fato.
//     A busca também: o 200 com um corpo que não dá pra ler e o teto de 2.000 reclamações por estado não são "acabou".
//   · O 404 do retorno numa devolução que JÁ TINHA o retorno guardado não apaga o que estava guardado (o ML diria que ela
//     nunca teve devolução, e ela sairia do total calada): conta como leitura que falhou, e a coleta diz.
//   · O antes e o depois do que foi refeito (`recalculo`) são pela MESMA conta do resumo (`noTotalDoPainel`): o que cada
//     devolução somava no total do painel antes de refazer e o que soma depois — a que tinha o valor vindo do histórico
//     de vendas (sem SKU guardado) fica fora da comparação e é contada (`sem_comparacao`: a coleta não sabe quanto era).
//   · A coleta entrou na rotina da madrugada (lib/checkout/noturna-empresa): só rodava quando alguém abria a URL. Lá ela
//     detalha até 400 por noite (`opts.lote`); pela rota, 120.
//
//  28/12/2026 (auditoria do Codex, fichas A109 a A112, A115 e A116):
//   · A109 — o retorno que ainda está no caminho (qualquer estado que não seja o fim) entra no rodízio, mesmo com a reclamação encerrada e o dinheiro
//     já devolvido: ele ficava `shipped` pra sempre. Para no fim (entregue, cancelado…) ou depois de 120 dias;
//   · A110 — a variação do retorno que NÃO é a do pedido não casa, nem quando o retorno vem sem o anúncio e o pedido tem um item só (levava o SKU e o
//     preço da outra). O que já estava guardado com variação é relido uma vez (`casamento`), no lugar que sobrar do lote;
//   · A111 — quantidade ou valor que não se sabe é null no SKU (e na linha dos demais, contado em `sem_qtd`/`sem_valor`), nunca zero;
//   · A112 — a devolução de mais de um produto diz cada um (`itens`), em vez de pôr a soma no primeiro; e o custo do retorno se divide entre eles;
//   · A115 — o dia vai até a meia-noite seguinte, sem ela: a devolução das 23:59:59,5 não caía em dia nenhum;
//   · A116 — uma coleta por empresa de cada vez: duas liam o arquivo inteiro e a última a gravar apagava o que a outra achou. A da madrugada
//     espera a que está rodando; a da rota responde que há outra.
//
//  29/12/2026 — o ML que pede pra esperar (HTTP 429) não é mais leitura que falhou: a coleta espera e tenta de novo (lib/ml-espera-429; a
//   madrugada até 4 min no total, a da rota até 30 s). Acabou a espera e ele segue recusando: para ali, e o resto fica na fila.
//
//  31/12/2026 — A RECLAMAÇÃO QUE O ML NÃO DEIXA MAIS LER. Toda madrugada a etapa saía com erro por causa de 4 reclamações (3 na Girassol, 1 na
//   AMBTotal): o ML responde 404 pro retorno que já existiu, ou 403 só naquela. Não é leitura que falhou — é a resposta dele —, e a coleta insistia
//   pra sempre, reprovava a noite e segurava o "atualizado com sucesso" do painel. Agora: a recusa em DIAS_DE_RECUSA dias diferentes tira a reclamação da
//   fila — desde que na mesma coleta o ML tenha mostrado o MESMO tipo de dado de outra (o retorno, se recusou o retorno; o pedido, se recusou o
//   pedido): senão o problema é a permissão da conta ou o token, e segue sendo erro (Codex #2615). O que estava guardado dela NÃO muda; o painel diz quantas são; ela é relida de RELER_EM_DIAS em RELER_EM_DIAS, e na hora em que o ML
//   disser que ela mudou. Falha de rede, 429 e 5xx não contam como recusa.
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

/* o retorno acabou: nada mais muda no caminho dele (o que não está aqui — opened, pending, label_generated, shipped, e o que o ML inventar — ainda anda) */
const RETORNO_ACABOU = ['delivered', 'closed', 'cancelled', 'expired', 'failed', 'not_delivered'];
const DIAS_NO_CAMINHO = 120;
const { dividir } = require('./dividir-centavos');
const ESPERA = require('./ml-espera-429');

/* (31/12) a reclamação que o ML não deixa mais ler: `recusado` = { desde, ultimo (o dia, em Brasília), dias (quantos dias diferentes), motivo, reler } */
const DIAS_DE_RECUSA = 3, RELER_EM_DIAS = 7;
const diaDeHoje = () => new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
const naoMostra = d => Boolean(d && d.recusado && d.recusado.dias >= DIAS_DE_RECUSA);
const descansando = d => naoMostra(d) && d.recusado.reler !== true &&
  Date.parse(diaDeHoje()) - Date.parse(d.recusado.ultimo) < RELER_EM_DIAS * 86400000;

const CASAMENTO = 2;          // (A110) a conferência da variação: o detalhe feito por ela leva `casamento: 2`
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
  if (!anuncio) {
    const so = itens.length === 1 ? itens[0] : null;
    return so && variacao && so.item.variation_id != null && String(so.item.variation_id) !== variacao ? null : so;
  }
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

// (Codex #1284) Quanto UMA devolução guardada soma no total do painel — a MESMA conta do resumo (resumoDevolucoesML):
//   null                → não entra (reclamação sem devolução; devolução expirada ou cancelada — o ML devolveu o dinheiro)
//   { valor, sem_valor } → regra nova: a soma dos itens que têm valor; `sem_valor` = algum item sem valor (ou nenhum item)
//   { valor }           → regra antiga com o SKU guardado: o valor guardado
//   { historico: true } → regra antiga SEM o SKU guardado: o resumo pergunta ao histórico de vendas — a coleta não sabe
function noTotalDoPainel(d) {
  if (!d || d.sem_retorno) return null;
  if (STATUS_SEM_EFEITO.indexOf(String(d.status_retorno || d.status || '').toLowerCase()) >= 0) return null;
  if (d.regra === REGRA) {
    const itens = Array.isArray(d.itens) ? d.itens : [];
    return { valor: _c2(itens.reduce((a, x) => a + (x.valor != null ? x.valor : 0), 0)), sem_valor: !itens.length || itens.some(x => x.valor == null) };
  }
  return d.sku ? { valor: _num(d.valor_item) } : { historico: true };
}

/* (A116) a coleta que está rodando, por arquivo (a empresa) */
const _coletas = new Map();
async function coletarDevolucoesML(ctx, dias, opts) {
  const chave = arqDev(ctx);
  while (_coletas.has(chave)) {
    const c = _coletas.get(chave);
    if (!(opts && opts.esperar === true)) return { ok: false, ocupado: true, erro: 'já tem uma coleta das devoluções desta empresa rodando (começou às ' + new Date(c.desde).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }) + ') — tente daqui a alguns minutos' };
    await c.fim;
  }
  let soltar; _coletas.set(chave, { desde: Date.now(), fim: new Promise(r => { soltar = r; }) });
  try { return await _coletar(ctx, dias, opts); } finally { _coletas.delete(chave); soltar(); }
}

async function _coletar(ctx, dias, opts) {
  const total = Math.min(365, Math.max(1, Number(dias) || 60));
  const limite = Date.now() - total * 86400000;
  const H = { headers: { Authorization: 'Bearer ' + ctx.token } };
  const ml = ESPERA.criar({ dorme: ctx.dorme, tetoMs: opts && opts.esperar === true ? undefined : 30000 });   /* (a rota aberta na mão não pode passar do prazo do navegador) */
  const arq = ctx.readJson(arqDev(ctx), { devolucoes: {}, atualizado: null, ok_em: null });
  arq.devolucoes = arq.devolucoes || {};
  // 14/08 — o detalhe (SKU/valor/custo) só é buscado de quem ainda não tem, pra não repetir
  // chamada à toa. Quando a REGRA muda (foi o caso: SKU passou a vir do pedido do ML),
  // `?refazer=1` limpa o marcador e reprocessa os que já estavam guardados.
  const refazer = Boolean(opts && opts.refazer);
  let reprocessados = 0;
  if (refazer) {
    /* (13/12) marca em vez de apagar o carimbo: o detalhe refeito ainda sabe se o registro era da regra antiga */
    for (const d of Object.values(arq.devolucoes)) { if (d && d.detalhe_em) { d.refazer = true; reprocessados++; } if (d && d.recusado) d.recusado.reler = true; }
  }
  let vistas = 0, novas = 0, comRetorno = 0, erro = null;
  const vistaAberta = {};   /* (14/12) as reclamações ABERTAS vistas nesta coleta (o detalhe delas é relido — ver `emAberto`) */
  const recalculo = { refeitas: 0, valor_antes: 0, valor_depois: 0, ficaram_sem_valor: 0, sem_comparacao: 0 };

  let sellerId = null;
  try {
    const rm = await ml.get('https://api.mercadolibre.com/users/me', H);
    const dm = await rm.json().catch(() => null);
    if (rm.ok && dm && dm.id) sellerId = dm.id;
  } catch (e) {}
  if (!sellerId) return { ok: false, erro: 'não consegui identificar o vendedor (/users/me)' };

  const base = 'players.user_id=' + sellerId + '&players.role=respondent&sort=date_created:desc&limit=50';
  for (const st of ['opened', 'closed']) {
    let parar = false, cheia = false;
    for (let off = 0; off < 2000 && !parar; off += 50) {
      cheia = false;
      let dc = null;
      try {
        const rc = await ml.get('https://api.mercadolibre.com/post-purchase/v1/claims/search?' + base + '&status=' + st + '&offset=' + off, H);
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
        // (Codex #1284) o 200 com um corpo que não dá pra ler NÃO é "acabaram as reclamações": a busca parou no meio
        if (!dc || typeof dc !== 'object') { erro = erro || ('claims/search ' + st + ': resposta que não dá pra ler'); break; }
        /* 23/12 (auditoria do Codex de 14/12, A114: "Resposta vazia do ML pode apagar a retenção e interromper a revisão") — o 200
           com um objeto SEM a lista (`data`) não é "nenhuma reclamação": o ML sempre manda a lista, nem que vazia. Sem ela a busca
           parou no meio — a coleta não sai como boa (antes: sucesso com zero vistas) */
        if (!Array.isArray(dc.data)) { erro = erro || ('claims/search ' + st + ': resposta sem a lista de reclamações'); break; }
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
        /* 14/12 (revisão do Codex de 14/12, R13 — "o coletor informa sucesso com R$ 100 de retorno cancelado"): o detalhe era lido
           UMA vez. A reclamação aberta, com a etiqueta gerada e R$ 100 retidos, era encerrada depois (o retorno cancelado, o
           dinheiro liberado) — e o painel seguia com R$ 100 e uma retenção, até alguém forçar o `refazer`. Agora a reclamação que
           MUDOU desde o detalhe (o estado, a etapa ou a hora da última mudança) é relida */
        const mudou = String(reg.status || '') !== String(c.status || '') || String(reg.etapa || '') !== String(c.stage || '') ||
          String(reg.atualizado_em || '') !== String(c.last_updated || '');
        if (reg.detalhe_em && mudou) reg.reconsultar = true;
        if (reg.recusado && mudou) reg.recusado.reler = true;   /* (31/12) o ML mexeu nela: pode ter voltado a mostrar */
        if (String(c.status || '') === 'opened') vistaAberta[id] = 1;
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
      cheia = true;
      await new Promise(r => setTimeout(r, 250));
    }
    // (Codex #1284) o teto de 2.000 por estado, com a última página cheia e sem ter chegado ao fim da janela: tem mais, e
    // não foi visto — a coleta não está completa
    if (cheia && !parar) erro = erro || ('claims/search ' + st + ': passou de 2000 reclamações na janela — o fim dela não foi visto');
  }

  // o detalhe (o pesado: 1 leitura do retorno + 1 de cada pedido + 1 do custo, por devolução) — de quem ainda não tem, de
  // quem foi pedido pra refazer, e (13/12) de quem foi detalhado pela regra ANTIGA: esses são refeitos sozinhos
  const semDetalhe = d => d && (!d.detalhe_em || d.regra !== REGRA || d.refazer === true);
  /* 14/12 (R13) — e de quem precisa ser RELIDO: a reclamação que mudou desde o detalhe (`reconsultar`, acima) e a que ainda está
     EM ABERTO — aberta (vista nesta coleta) ou com o dinheiro retido: o desfecho (o retorno cancelado, o dinheiro liberado) só se
     sabe relendo. Na fila, depois das que ainda não têm detalhe */
  /* (A109) o retorno ainda no caminho: o cabeçalho da reclamação encerrada não muda mais, e só relendo se sabe que ele chegou */
  const noCaminho = d => { const st = String(d.status_retorno || '').toLowerCase(); return Boolean(st) && !d.sem_retorno && RETORNO_ACABOU.indexOf(st) < 0 && Date.now() - Date.parse(d.criado_em) < DIAS_NO_CAMINHO * 86400000; };
  const emAberto = d => Boolean(d && d.detalhe_em && (vistaAberta[String(d.claim_id)] || String(d.dinheiro || '') === 'retained' || noCaminho(d)));
  /* (A110) guardada antes da conferência da variação, com variação e valor: relida uma vez */
  const semConferir = d => Boolean(d && d.casamento !== CASAMENTO && Array.isArray(d.itens) && d.itens.some(x => x && x.variacao_id && x.valor != null));
  const falta = d => d && !descansando(d) && (semDetalhe(d) || d.reconsultar === true || emAberto(d) || semConferir(d));
  /* (Codex #1308) a fila, em três vezes — e o lote não deixa ninguém pra trás pra sempre:
       0 — a que ainda não tem detalhe (e nunca falhou);
       1 — a que mudou desde o detalhe (e nunca falhou);
       2 — o RODÍZIO: a relida de sempre (aberta ou com o dinheiro retido) e TODA a que já falhou. Nela vai na frente a TENTADA há
           mais tempo (o detalhe ou a falha mais antiga): a relida que dá certo e segue em aberto vai pro fim (senão, com mais em
           aberto do que cabe no lote, eram relidas sempre as mesmas), e a que falha também (senão a que o ML não responde, marcada
           pra reler, passava na frente das em aberto coleta após coleta — e, sem detalhe, na frente de todas as relidas).
     Nas vezes 0 e 1, também a detalhada há mais tempo primeiro (a que nunca foi, antes de todas) */
  const vez = d => ((Number(d.detalhe_tentativas) || 0) > 0 ? 2 : semDetalhe(d) ? 0 : d.reconsultar === true ? 1 : emAberto(d) ? 2 : 3);   /* 3: só a conferência da variação — no lugar que sobrar */
  const tentadaEm = d => { const a = String(d.detalhe_em || ''), b = String(d.detalhe_falhou_em || ''); return a > b ? a : b; };
  /* quantas por coleta: 120 (a rota aberta na mão: responde em ~1 min); a madrugada pede mais (`opts.lote`, até 400) — é
     ela que refaz o que estava guardado pela regra antiga, e à noite cabe; o `refazer` vai no teto */
  const porColeta = refazer ? 400 : Math.min(400, Math.max(1, Math.floor(Number(opts && opts.lote)) || 120));
  const pendentes = Object.values(arq.devolucoes).filter(falta)
    .sort((a, b) => vez(a) - vez(b) || tentadaEm(a).localeCompare(tentadaEm(b)))
    .slice(0, porColeta);
  let detalhados = 0, detalhesFalharam = 0, falharamSemDetalhe = 0, primeiraFalha = null;
  /* o que o ML mostrou nesta coleta ('retorno', 'pedido'), e as que falharam: { d, falha, recusou } — `recusou`: o que ele recusou dela, ou null
     quando alguma leitura falhou de outro jeito. Se é recusa só daquela, só se sabe no fim */
  const leu = new Set(), comFalha = [];
  for (const d of pendentes) {
    if (ml.esgotou()) {   /* o ML segue recusando depois de toda a espera: insistir só piora. O que falta continua na fila */
      erro = erro || 'o Mercado Livre pediu pra esperar (HTTP 429) além do tempo da coleta: parei antes do fim da fila — a próxima continua daqui';
      break;
    }
    const antiga = Boolean(d.detalhe_em) && d.regra !== REGRA;                      // detalhada pela regra de antes: vou comparar
    const valorDeAntes = antiga && typeof d.valor_item === 'number' && isFinite(d.valor_item) ? d.valor_item : null;
    const antesNoPainel = antiga ? noTotalDoPainel(d) : null;                       // o que ela somava no total do painel antes de refazer
    const tinhaRetorno = Boolean(d.detalhe_em) && !d.sem_retorno;                   // o detalhe guardado diz que ela TINHA retorno
    let falha = null, recusou = [], semRetorno = false, linhas = null;
    const falhou = (o, recusa) => { if (!falha) falha = o; if (!recusa) recusou = null; else if (recusou) recusou.push(recusa); };   // (a 1ª leitura que falhou é a que a coleta diz)
    const motivo = (e) => String((e && e.message) || e).slice(0, 80);
    // 1) o retorno: as linhas (pedido, anúncio, variação, quantidade devolvida × comprada), o status e o dinheiro
    try {
      const r1 = await ml.get('https://api.mercadolibre.com/post-purchase/v2/claims/' + d.claim_id + '/returns', H);
      if (r1.status === 404) {
        // resposta normal: reclamação sem devolução — menos pra quem JÁ TINHA o retorno guardado: aí o 404 não apaga o
        // que estava guardado (ela sairia do total como se nunca tivesse tido devolução)
        if (tinhaRetorno) falhou('o ML respondeu 404 pro retorno de uma devolução que já tinha o retorno guardado', 'retorno');
        else semRetorno = true;
      } else if (r1.ok) {
        const j1 = await r1.json().catch(() => null);
        if (!j1 || typeof j1 !== 'object') falhou('o retorno: resposta que não dá pra ler');
        /* 23/12 (A114) — o retorno SEM o estado (`status`: label_generated, shipped, delivered, cancelled…) não é um retorno lido:
           o objeto vazio passava, apagava o estado físico e o do dinheiro (R$ 100 retidos viravam "nada retido"), refazia os
           itens pelo pedido e tirava a marca de reler. Agora é falha de leitura: tudo fica como estava e a próxima coleta relê */
        else if (typeof j1.status !== 'string' || !j1.status.trim()) falhou('o retorno: resposta sem o estado do retorno');
        else {
          linhas = (Array.isArray(j1.orders) ? j1.orders : []).filter(o => o && typeof o === 'object');
          d.status_retorno = j1.status || null;                         // label_generated, shipped…
          d.dinheiro = j1.status_money || null;                         // retained = ainda não devolvido
          d.tipo_retorno = j1.subtype || null;                          // return_total / parcial
          comRetorno++; leu.add('retorno');
        }
      } else falhou('o retorno: HTTP ' + r1.status, r1.status === 403 ? 'retorno' : null);   // 5xx, 429…: não é resposta — tenta de novo depois
    } catch (e) { falhou('o retorno: ' + motivo(e)); }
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
        const ro = await ml.get('https://api.mercadolibre.com/orders/' + id, H);
        if (ro.ok) { const jo = await ro.json().catch(() => null);
          if (!jo || typeof jo !== 'object') falhou('o pedido ' + id + ': resposta que não dá pra ler');
          else if (jo.id == null || !Array.isArray(jo.order_items)) falhou('o pedido ' + id + ': resposta sem o pedido (sem o número ou sem os itens)');   // (A114) o objeto vazio não é o pedido
          else { pedidos[id] = jo; leu.add('pedido'); } }
        else if (ro.status !== 404) falhou('o pedido ' + id + ': HTTP ' + ro.status, ro.status === 403 ? 'pedido' : null);   // 404: o pedido não existe pra esta conta — repetir não muda
      } catch (e) { falhou('o pedido ' + id + ': ' + motivo(e)); }
    }
    const principal = pedidos[String(d.order_id || '')] || null;
    if (principal && principal.pack_id) d.pack_id = String(principal.pack_id);
    if (principal && principal.status) d.status_pedido = principal.status;
    // 3) o custo de retorno (veio zero nos casos abertos — ver o cabeçalho). É só informativo (o custo de verdade vem do
    //    faturamento do ML) e não se sabe o que esta leitura responde quando não há custo: a que falha NÃO segura o
    //    detalhe. (Codex #1284) Mas a resposta que não traz um valor não vira zero por cima do custo que estava guardado.
    try {
      const r2 = await ml.get('https://api.mercadolibre.com/post-purchase/v1/claims/' + d.claim_id + '/charges/return-cost', H);
      if (r2.ok) { const j2 = await r2.json().catch(() => null); if (j2 && typeof j2 === 'object' && j2.amount != null && isFinite(Number(j2.amount))) d.custo_retorno = _num(j2.amount); }
    } catch (e) {}
    // 4) dá por detalhado — menos quando uma leitura FALHOU: aí o valor, os itens e o carimbo ficam como estavam (o status
    //    do retorno, se foi lido, já vale) e a próxima coleta tenta de novo. A coleta conta a falha e guarda a 1ª pra dizer.
    if (falha) {
      /* (Codex #1308) a RELIDA que falhou no meio — o retorno lido (e o dinheiro, já liberado, gravado), o pedido não — fica
         marcada pra reler: senão saía da fila (nem aberta, nem retida, nem mudada) com os itens e o valor de antes, e a coleta
         seguinte saía boa sem relê-la */
      if (d.detalhe_em) d.reconsultar = true;
      d.detalhe_tentativas = (Number(d.detalhe_tentativas) || 0) + 1;
      d.detalhe_falhou_em = new Date().toISOString();   // (a hora da falha: o lugar dela no rodízio — ver `vez`)
      comFalha.push({ d, falha, recusou });
    } else {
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
      d.regra = REGRA; d.casamento = CASAMENTO;
      d.detalhe_em = new Date().toISOString();
      delete d.refazer; delete d.reconsultar; delete d.detalhe_tentativas; delete d.detalhe_falhou_em; delete d.recusado;
      detalhados++;
      if (antiga) {
        d.valor_antes = valorDeAntes;                                              // o valor pela regra de antes — fica guardado
        recalculo.refeitas++;
        // (Codex #1284) o antes e o depois pela conta do RESUMO (noTotalDoPainel): o que esta devolução somava no total do
        // painel antes de refazer e o que soma agora — é a comparação do número que o dono via com o que passa a ver. A que
        // não entra (sem devolução, expirada, cancelada) soma zero do lado em que não entra; a de dois itens, um com valor
        // e um sem, soma o que tem valor (como o painel) e conta em `ficaram_sem_valor`.
        const depois = noTotalDoPainel(d);
        if (antesNoPainel && antesNoPainel.historico) recalculo.sem_comparacao++;   // o valor de antes vinha do histórico de vendas: a coleta não sabe quanto era
        else {
          recalculo.valor_antes = _c2(recalculo.valor_antes + (antesNoPainel ? antesNoPainel.valor : 0));
          recalculo.valor_depois = _c2(recalculo.valor_depois + (depois ? depois.valor : 0));
        }
        if (depois && depois.sem_valor) recalculo.ficaram_sem_valor++;
      }
    }
    await new Promise(r => setTimeout(r, 200));
  }
  /* (31/12) a recusa do ML × a leitura que falhou */
  for (const { d, falha, recusou } of comFalha) {
    const soDela = Boolean(recusou && recusou.every(x => leu.has(x)));
    if (soDela) {
      const hoje = diaDeHoje(), r = d.recusado || (d.recusado = { desde: hoje, ultimo: null, dias: 0 });
      if (r.ultimo !== hoje) { r.dias++; r.ultimo = hoje; }
      r.motivo = falha; delete r.reler;
      if (naoMostra(d)) delete d.refazer;   /* o pedido de refazer foi tentado; ela volta sozinha na releitura */
    }
    if (soDela && naoMostra(d)) continue;   /* já se sabe: não reprova a coleta. (Codex #2615) A prova é a de HOJE: a que já estava fora da fila não esconde a permissão que a conta perdeu depois */
    detalhesFalharam++;
    if (semDetalhe(d) && !naoMostra(d)) falharamSemDetalhe++;   // (a relida que falhou não está em `sem_detalhe`: não sai do `na_fila`)
    if (!primeiraFalha) primeiraFalha = 'reclamação ' + d.claim_id + ' — ' + falha;
  }
  const naoMostradas = Object.values(arq.devolucoes).filter(naoMostra).length;
  const aindaAntigas = Object.values(arq.devolucoes).filter(d => d && d.detalhe_em && d.regra !== REGRA && !naoMostra(d)).length;
  const aindaSemDetalhe = Object.values(arq.devolucoes).filter(d => semDetalhe(d) && !naoMostra(d)).length;   /* (14/12: a relida da que está em aberto não é "sem detalhe") */

  // (Codex #1284) a leitura do detalhe que falhou É erro da coleta: ela não sai como boa, a madrugada reprova a etapa e o
  // `ok_em` (o "atualizado com sucesso" do painel) não anda
  if (detalhesFalharam) {
    const txt = detalhesFalharam + (detalhesFalharam === 1 ? ' devolução' : ' devoluções') + ' com a leitura do detalhe falhando (a 1ª: ' + primeiraFalha + ') — ficam como estavam; a próxima coleta tenta de novo';
    erro = erro ? erro + ' | ' + txt : txt;
  }
  arq.atualizado = new Date().toISOString();
  if (!erro) arq.ok_em = arq.atualizado;
  ctx.writeJson(arqDev(ctx), arq);
  return { ok: !erro, dias_pedidos: total, vistas, novas, reprocessados, com_retorno: comRetorno,
    /* (Codex #1284) `detalhados_agora`: as que detalhou DE FATO; `detalhes_falharam`: as que tentou e a leitura falhou; `na_fila`: as
       que nem tentou (o teto do lote) — as duas últimas somam `sem_detalhe` (Codex #1308: menos a RELIDA que falhou, que já tinha
       detalhe — ela conta em `detalhes_falharam`, não em `sem_detalhe`) */
    detalhados_agora: detalhados, detalhes_falharam: detalhesFalharam, guardadas: Object.keys(arq.devolucoes).length,
    /* (13/12) o que esta coleta refez da regra antiga — o antes e o depois —, e o que ainda falta */
    recalculo, na_regra_antiga: aindaAntigas, sem_detalhe: aindaSemDetalhe, na_fila: aindaSemDetalhe - falharamSemDetalhe,
    ml_nao_mostra: naoMostradas, erro };
}

// O texto da coleta pro resumo da madrugada (lib/checkout/noturna-empresa): o que viu, o que detalhou — e, do que refez
// da regra antiga, o antes e o depois.
function textoDaColeta(r) {
  if (!r) return 'sem resposta';
  const brl = v => 'R$ ' + (Number(v) || 0).toFixed(2).replace('.', ',');
  let t = (r.novas || 0) + ' novas de ' + (r.vistas || 0) + ' vistas · ' + (r.detalhados_agora || 0) + ' detalhadas · ' + (r.guardadas || 0) + ' no total';
  const rc = r.recalculo;
  if (rc && rc.refeitas) {
    /* (Codex #1284) o que ficou fora da comparação é dito: o antes → depois é só das que a coleta sabia quanto valiam */
    const obs = [].concat(rc.ficaram_sem_valor ? [rc.ficaram_sem_valor + ' sem valor'] : [], rc.sem_comparacao ? [rc.sem_comparacao + ' fora da comparação: o valor de antes vinha do histórico de vendas'] : []);
    t += ' · ' + rc.refeitas + ' refeitas da regra antiga: ' + brl(rc.valor_antes) + ' → ' + brl(rc.valor_depois) + (obs.length ? ' (' + obs.join('; ') + ')' : '');
  }
  if (r.na_regra_antiga) t += ' · ' + r.na_regra_antiga + ' ainda na regra antiga';
  if (r.ml_nao_mostra) t += ' · ' + r.ml_nao_mostra + ' que o ML não deixa mais ler (fica' + (r.ml_nao_mostra === 1 ? '' : 'm') + ' com o que já estava guardado)';
  return t;
}

// resumo do período — o SKU e o valor vêm do pedido NO ML, por item (regra 2); o histórico só entra pro que ainda não tem o detalhe novo
async function resumoDevolucoesML(ctx, de, ate) {
  const arq = ctx.readJson(arqDev(ctx), { devolucoes: {} });
  const dev = arq.devolucoes || {};
  const ini = Date.parse(de + 'T00:00:00-03:00'), fim = Date.parse(ate + 'T00:00:00-03:00') + 86400000;   // (A115) a meia-noite seguinte, sem ela
  const porMotivo = {}, porSku = {}, porStatus = {};
  // 14/08 — MEDIDO na 1ª rodada: casar o pedido só com o cache dos bipados deixou `valor: 0`
  // em tudo e `sku: null` em 7 de 20 — o cache guarda ~7 dias e a devolução de julho já saiu
  // dele. O histórico (Supabase) tem SKU e valor de TUDO; é dele que a informação vem agora,
  // com o cache como atalho pros pedidos recentes.
  // (13/12) só de quem ainda precisa dele: a devolução DO PERÍODO que não tem o detalhe da regra nova nem o SKU do
  // pedido (antes perguntava de todas as guardadas, a cada abertura do painel)
  const noPeriodo = d => { const t = Date.parse(d && d.criado_em); return isFinite(t) && t >= ini && t < fim; };
  const doHistorico = (typeof ctx.buscarNoHistorico === 'function')
    ? await ctx.buscarNoHistorico(Object.values(dev).filter(d => noPeriodo(d) && d.regra !== REGRA && !d.sku).map(d => d.order_id).filter(Boolean))
    : {};
  /* (A111) o que não se sabe é contado, e não vira zero */
  const noSku = (chave, nome, q, v, c) => {
    const x = porSku[chave] || (porSku[chave] = { sku: chave, nome: nome || null, qtd: null, valor: null, custo_retorno: 0, sem_qtd: 0, sem_valor: 0 });
    if (q != null) x.qtd = (x.qtd || 0) + q; else x.sem_qtd++;
    if (v != null) x.valor = _c2((x.valor || 0) + v); else x.sem_valor++;
    x.custo_retorno = _c2(x.custo_retorno + c);
  };
  let qtd = 0, custo = 0, semRetorno = 0, aindaRetido = 0, semEfeito = 0, valorTotal = 0, semValor = 0, naRegraAntiga = 0, mlNaoMostra = 0;
  const lista = [];
  for (const d of Object.values(dev)) {
    if (!noPeriodo(d)) continue;
    if (d.sem_retorno) { semRetorno++; continue; }
    const st = String(d.status_retorno || d.status || '').toLowerCase();
    porStatus[st || '?'] = (porStatus[st || '?'] || 0) + 1;
    if (STATUS_SEM_EFEITO.indexOf(st) >= 0) { semEfeito++; continue; }   // ML devolveu o dinheiro pra loja
    qtd++;
    if (naoMostra(d)) mlNaoMostra++;
    custo = Math.round((custo + _num(d.custo_retorno)) * 100) / 100;
    const motTxt = MOTIVO_ML[d.motivo] || d.motivo || 'sem motivo';
    porMotivo[motTxt] = (porMotivo[motTxt] || 0) + 1;
    if (String(d.dinheiro || '') === 'retained') aindaRetido++;
    // 14/08 (regra do Diego): a fonte é o MARKETPLACE. Bipe é evento de operação, não fonte
    // de dado — o fallback que lia o cache do checkout saiu daqui. Ordem: pedido no ML
    // (seller_sku, título, preço) → histórico (que também nasce do marketplace, pelo order ou
    // pelo pack). Sem cache de conferência no meio.
    let itens = [];
    if (d.regra === REGRA) {
      // 13/12 (Codex 6.1) — a regra nova: por ITEM. Cada item que voltou entra no SKU DELE, com preço unitário ×
      // quantidade DEVOLVIDA. O item sem valor (não casou com o pedido, ou sem a quantidade) fica fora do total — e a
      // devolução é contada em `sem_valor`, pra tela dizer. O total é a soma do que entrou por SKU: os dois batem.
      const dela = Array.isArray(d.itens) ? d.itens : [];
      if (!dela.length || dela.some(x => x.valor == null)) semValor++;
      /* (A112) sempre na mesma ordem: a do ML pode vir trocada, e a descrição e o custo de cada um não mudam por isso */
      itens = dela.slice().sort((a, b) => [a.sku || SEM_SKU, a.item_id, a.variacao_id].join('|').localeCompare([b.sku || SEM_SKU, b.item_id, b.variacao_id].join('|')));
      const entram = itens.filter(x => x.valor != null || x.sku), partes = dividir(_num(d.custo_retorno), entram.map(x => x.valor));   // o custo é da devolução: dividido entre os itens dela
      entram.forEach((x, i) => {
        noSku(x.sku || SEM_SKU, x.sku ? x.nome : null, x.qtd_devolvida, x.valor, partes[i]);
        if (x.valor != null) valorTotal = _c2(valorTotal + x.valor);
      });
    } else {
      // ainda pela conta de antes (o 1º item × a quantidade comprada), ou sem detalhe nenhum: segue como era até a
      // coleta refazer — e é contada, pra tela avisar que o total ainda tem valor da regra antiga
      if (!naoMostra(d)) naRegraAntiga++;   /* (31/12) a que o ML não mostra mais a madrugada não refaz */
      const info = (d.sku ? { sku: d.sku, nome: d.nome || null, valor: d.valor_item } : null)
        || (doHistorico && doHistorico[String(d.order_id || '')])
        || (doHistorico && d.pack_id && doHistorico[String(d.pack_id)]);
      if (info && info.sku) {
        noSku(info.sku, info.nome, d.qtd_devolvida || 1, info.valor, _num(d.custo_retorno));
        valorTotal = _c2(valorTotal + (info.valor || 0));
        itens = [{ sku: info.sku, nome: info.nome || null, qtd_devolvida: d.qtd_devolvida, valor: info.valor }];
      } else if (naoMostra(d)) semValor++;   /* sem valor nenhum e sem quem o traga: é dita */
    }
    /* (A112) o SKU só quando a devolução é de um produto só; sempre com a lista do que voltou */
    const skus = Array.from(new Set(itens.map(x => x.sku || SEM_SKU)));
    lista.push({ claim_id: d.claim_id, order_id: d.order_id, sku: skus.length === 1 && itens[0].sku ? itens[0].sku : null, produtos: skus.length,
      itens: itens.map(x => ({ sku: x.sku || null, nome: x.nome || null, qtd: x.qtd_devolvida != null ? x.qtd_devolvida : null, valor: x.valor != null ? x.valor : null })), motivo: d.motivo || null,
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
    /* (31/12) as que o ML não deixa mais ler: estão na conta com o que já estava guardado */
    ml_nao_mostra: mlNaoMostra,
    por_motivo: porMotivo, por_status: porStatus,
    por_sku: todosSkus.slice(0, 30),
    demais_skus: { skus: resto.length, qtd: resto.reduce((a, x) => a + (x.qtd || 0), 0), valor: _c2(resto.reduce((a, x) => a + (x.valor || 0), 0)), sem_qtd: resto.reduce((a, x) => a + x.sem_qtd, 0), sem_valor: resto.reduce((a, x) => a + x.sem_valor, 0) },
    maiores: lista.sort((a, b) => (b.custo_retorno - a.custo_retorno) || 0).slice(0, 20),
    nota: 'SKU/valor vem do PROPRIO pedido no ML, POR ITEM: o item que voltou, no preco unitario x a quantidade DEVOLVIDA. O custo real segue vindo do faturamento: em arrependimento com produto OK o ML nao cobra retorno do vendedor (por isso quase tudo zero). Devolucao expirada/cancelada NAO entra no total — o ML liberou o dinheiro de volta.',
    atualizado: arq.atualizado || null, coleta_ok_em: arq.ok_em || null
  };
}

module.exports = { coletarDevolucoesML, resumoDevolucoesML, textoDaColeta, itemDoPedido, itensDaDevolucao, REGRA, SEM_SKU };
