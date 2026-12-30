'use strict';
// ════════════════════════════════════════════════════════════════════════════════
//  FINANCEIRO DO TIKTOK SHOP — código único, multi-empresa (14/08/2026)
// ════════════════════════════════════════════════════════════════════════════════
//  Fecha o último canal grande sem dado próprio: R$ 187 mil no ano só na Girassol,
//  com tarifa vinda do Bling e sem conferência. (No ML e na Shopee, conferir revelou
//  R$ 107 mil de tarifa invisível e o rebate que ninguém somava.)
//
//  MEDIDO NO DADO REAL (3 extratos + 4 transações, 15/08):
//   · a identidade fecha SEMPRE:  revenue + fee + shipping_cost + adjustment = settlement
//     (fee e shipping_cost já vêm NEGATIVOS quando são custo)
//   · a taxa do TikTok é  **R$ 2,00 fixo + 12% do valor**  — conferido em 3 pedidos:
//     49,90→7,98 · 37,90→6,54 · 29,90→5,58. Desses 12%, só 6% têm campo próprio
//     (`platform_commission_amount`); os outros 6% existem apenas dentro de `fee_amount`.
//     Por isso o parser usa `fee_amount` como a tarifa — não tenta reconstruir por partes.
//   · FRETE: `actual_shipping_fee` é o custo real e `platform_shipping_fee_discount` é o
//     subsídio do TikTok; o líquido já vem em `shipping_cost_amount`. Positivo = sobrou
//     dinheiro de frete pra loja (mesmo comportamento da Shopee).
//   · o extrato (`statements`) é POR PAGAMENTO; o detalhe (`statement_transactions`) é que
//     traz `order_id` — é dele que sai a margem por pedido.
//
//  ctx = { CACHE_DIR, path, readJson, writeJson, chamar(caminho, params, opts, loja) }
const _n = v => { const x = Number(v); return isFinite(x) ? Math.round(x * 100) / 100 : 0; };
const arq = (ctx, loja) => ctx.path.join(ctx.CACHE_DIR, '_tiktok_financeiro_' + (loja || 'girassol') + '.json');

/* 30/12/2026 (FORMATO 3 — o dono, sobre as devoluções no financeiro: "Tem.q ser no centavo, real, com prova e conferência"; Codex #2569):
   cada lançamento que NÃO é a venda (estorno, ajuste) fica guardado no pedido PELO NÚMERO DELE (`aj`), e as somas (`ajustes_depois`,
   `tarifa_devolvida`, `reembolso_cliente`, `frete_devolucao`, `taxa_adm_reembolso`, `tipos_vistos`) são sempre refeitas a partir dele. Antes eram
   somadas na hora, e três coisas saíam erradas: (1) o extrato relido (página que falhou, &refazer=1) somava o mesmo lançamento de novo; (2) o 1º
   estorno de uma venda mais velha que o extrato não guardava o reembolso ao comprador; (3) a venda que chegava depois do estorno apagava o reembolso
   e a tarifa devolvida dele. O que a própria venda traz (reembolso, frete de devolução, taxa) fica em `venda_*`. */
const _r2 = (v) => Math.round(v * 100) / 100;
function refazerSomas(p) {
  const l = Object.values(p.aj || {}), soma = (k) => _r2(l.reduce((s, x) => s + (Number(x[k]) || 0), 0));
  p.ajustes_depois = soma('s'); p.tarifa_devolvida = soma('tf');
  p.reembolso_cliente = _r2((Number(p.venda_reembolso) || 0) + soma('rc'));
  p.frete_devolucao = _r2((Number(p.venda_frete_devolucao) || 0) + soma('fd'));
  p.taxa_adm_reembolso = _r2((Number(p.venda_taxa_adm) || 0) + soma('ta'));
  p.tipos_vistos = Array.from(new Set((p.so_ajuste ? [] : [String(p.tipo || '').toUpperCase()]).concat(p.tipos_antigos || [], l.map((x) => x.tipo)))).filter(Boolean);
  return p;
}
/* o pedido guardado no formato de antes (somas sem os lançamentos) que recebe um lançamento novo: as somas dele viram UM lançamento ("antigo"),
   pra continuarem na conta — sem isso, refazer as somas apagaria o que ele já tinha */
function comLancamentos(p) {
  if (p.aj) return p;
  const n = (k) => Number(p[k]) || 0;
  p.aj = n('ajustes_depois') || n('tarifa_devolvida') || n('reembolso_cliente') || n('frete_devolucao') || n('taxa_adm_reembolso')
    ? { antigo: { tipo: null, s: n('ajustes_depois'), tf: n('tarifa_devolvida'), rc: n('reembolso_cliente'), fd: n('frete_devolucao'), ta: n('taxa_adm_reembolso') } } : {};
  p.tipos_antigos = (p.tipos_vistos || []).slice();
  return p;
}
const lancamentoDe = (t, feeCru, tipoT) => ({ tipo: tipoT, s: _n(t.settlement_amount), tf: Math.max(0, feeCru), rc: Math.abs(_n(t.customer_refund_amount)),
  fd: _r2(Math.abs(_n(t.actual_return_shipping_fee_amount)) + Math.abs(_n(t.return_shipping_fee_amount))), ta: Math.abs(_n(t.refund_administration_fee_amount)) });

const FORMATO = 3, TENTATIVAS_RECONSTRUIR = 3;

/* A RECONSTRUÇÃO do arquivo guardado no formato de antes: lê tudo de novo, num rascunho vazio, desde o extrato mais velho já lido, e só vale se fechar
   INTEIRA — a varredura sem erro, sem estourar páginas (as dos extratos e as de cada extrato), e com TODO extrato que já estava lido relido de novo
   (Codex #2580: com um faltando, não dá pra saber de qual pedido ele era). Do guardado continuam, marcados `formato_antigo`: o pedido que a releitura
   não trouxe, e a VENDA guardada de que a releitura só achou o estorno (o extrato da venda é mais velho que tudo que se releu) — o estorno relido
   nunca apaga a venda guardada.  → { ok: true, arquivo, resultado } | { ok: false, porque } */
async function reconstruir(ctx, loja, antigo) {
  const agora = Math.floor(Date.now() / 1000), quandos = Object.values(antigo.extratos).map((x) => Number(x && x.quando) || 0).filter((q) => q > 0);
  const dias = quandos.length ? Math.ceil((agora - Math.min(...quandos)) / 86400) + 2 : 400;
  let rascunho = null;
  const ctx2 = { CACHE_DIR: ctx.CACHE_DIR, path: ctx.path, chamar: (...a) => ctx.chamar(...a), readJson: () => ({ formato: FORMATO, pedidos: {}, extratos: {}, atualizado: null, ok_em: null }), writeJson: (a, d) => { rascunho = d; } };
  const r = await coletarFinanceiro(ctx2, loja, dias, { _rascunho: true });
  if (!r.ok || !rascunho) return { ok: false, porque: String(r.erro || 'a releitura não terminou').slice(0, 160) };
  if (rascunho.truncou_paginas) return { ok: false, porque: 'a lista de extratos passou do limite de páginas' };
  const faltam = Object.keys(antigo.extratos).filter((k) => !rascunho.extratos[k]);
  if (faltam.length) return { ok: false, porque: faltam.length + ' extrato(s) já lido(s) que o TikTok não listou de novo' };
  let mantidos = 0;
  for (const [sn, p] of Object.entries(antigo.pedidos)) {
    const novo = rascunho.pedidos[sn];
    if (!novo || (novo.so_ajuste && p && !p.so_ajuste)) { rascunho.pedidos[sn] = Object.assign({}, p, { formato_antigo: true }); mantidos++; }
  }
  return { ok: true, arquivo: rascunho, resultado: Object.assign({}, r, { migrados_do_formato_antigo: Object.keys(antigo.extratos).length, pedidos_do_formato_antigo: mantidos, guardados: Object.keys(rascunho.pedidos).length }) };
}

async function coletarFinanceiro(ctx, loja, dias, opts) {
  const total = Math.min(400, Math.max(1, Number(dias) || 60));
  const desde = Math.floor((Date.now() - total * 86400000) / 1000);
  const guardado = ctx.readJson(arq(ctx, loja), { pedidos: {}, extratos: {}, atualizado: null, ok_em: null });
  guardado.pedidos = guardado.pedidos || {}; guardado.extratos = guardado.extratos || {};
  // Codex (P2): o cache anterior foi gravado pela regra antiga (estorno sobrescrevia a venda).
  // Como os extratos já detalhados são PULADOS, a regra nova nunca rodaria neles sem alguém
  // lembrar do &refazer=1 — e a Girassol ficaria com dado sujo pra sempre. Versão do formato
  // resolve sozinho: mudou a versão, reprocessa os extratos uma vez.
  /* 30/12/2026: a troca pro formato 3 é uma RECONSTRUÇÃO (`reconstruir`, acima) — as somas antigas não dizem de qual lançamento vieram, então reler
     por cima dobraria tudo. Fechou inteira: o arquivo é trocado e a rodada acaba aqui. Não fechou: o guardado fica como estava, a coleta de sempre
     segue nele (os lançamentos novos já entram pelo número), e a reconstrução é tentada de novo nas próximas rodadas, até 3 vezes. */
  let reconstrucaoNaoFechou = null;
  if (Number(guardado.formato || 1) < FORMATO && !(opts && opts._rascunho)) {
    if (!Object.keys(guardado.pedidos).length && !Object.keys(guardado.extratos).length) guardado.formato = FORMATO;
    else if ((Number((guardado.reconstrucao || {}).tentativas) || 0) < TENTATIVAS_RECONSTRUIR) {
      const rec = await reconstruir(ctx, loja, guardado);
      if (rec.ok) { ctx.writeJson(arq(ctx, loja), rec.arquivo); return rec.resultado; }
      reconstrucaoNaoFechou = rec.porque;
      guardado.reconstrucao = { tentativas: (Number((guardado.reconstrucao || {}).tentativas) || 0) + 1, porque: rec.porque, em: new Date().toISOString() };
    }
  }
  let migrou = 0;
  if (Number(guardado.formato || 1) < 2) {
    migrou = Object.keys(guardado.extratos).length;
    guardado.extratos = {};
    guardado.formato = 2;
  }
  const refazer = Boolean(opts && opts.refazer);
  let extratosVistos = 0, novos = 0, pedidosVistos = 0, sobra = 0, erro = null, paginas = 0;
  let token = '';

  let truncou = false;   /* Codex #292: estourar as 60 páginas significa janela NÃO coberta */
  for (let volta = 0; volta < 60; volta++) {
    const params = { page_size: '50', sort_field: 'statement_time', sort_order: 'DESC' };
    if (token) params.page_token = token;
    let r = null;
    try { r = await ctx.chamar('/finance/202309/statements', params, {}, loja); }
    catch (e) { erro = 'statements: ' + String(e.message || e).slice(0, 140); break; }
    if (!r || !r.ok || !r.corpo || r.corpo.code !== 0) {
      erro = 'statements: ' + ((r && r.corpo && r.corpo.message) || ('HTTP ' + (r && r.http)));
      break;
    }
    paginas++;
    const lista = (r.corpo.data && r.corpo.data.statements) || [];
    if (!lista.length) break;
    let passouDaJanela = false;
    for (const st of lista) {
      const quando = Number(st.statement_time) || 0;
      if (quando && quando < desde) { passouDaJanela = true; continue; }
      extratosVistos++;
      const id = String(st.id);
      if (guardado.extratos[id] && !refazer) continue;   // extrato já detalhado
      // Codex (#105): o extrato era marcado como processado ANTES de baixar as transações —
      // se alguma página falhasse, ele ficava "pronto" com pedidos faltando e nunca mais era
      // revisitado (só com &refazer=1 na mão). Agora só entra no índice no fim, se tudo deu certo.
      let falhouDetalhe = false;
      const regExtrato = { id, quando, pago_em: st.payment_time || null, status: st.payment_status || null,
        receita: _n(st.revenue_amount), tarifa: _n(st.fee_amount), frete: _n(st.shipping_cost_amount),
        ajuste: _n(st.adjustment_amount), repasse: _n(st.settlement_amount) };
      // detalhe: é aqui que aparece o order_id
      let tk = '', semNumero = 0;
      for (let p2 = 0; p2 < 20; p2++) {
        const par2 = { page_size: '50', sort_field: 'order_create_time' };
        if (tk) par2.page_token = tk;
        let r2 = null;
        try { r2 = await ctx.chamar('/finance/202309/statements/' + id + '/statement_transactions', par2, {}, loja); }
        catch (e) { erro = erro || ('transactions ' + id + ': ' + String(e.message || e).slice(0, 120)); falhouDetalhe = true; break; }
        if (!r2 || !r2.ok || !r2.corpo || r2.corpo.code !== 0) { erro = erro || ('transactions ' + id + ': ' + ((r2 && r2.corpo && r2.corpo.message) || 'falhou')); falhouDetalhe = true; break; }
        const trs = (r2.corpo.data && r2.corpo.data.statement_transactions) || [];
        for (const t of trs) {
          const sn = String(t.order_id || '').trim();
          if (!sn) continue;
          pedidosVistos++;
          const receita = _n(t.revenue_amount);
          // 18/08 — ACHADO pelo /tiktok/nao-fecharam: em ESTORNO (receita negativa) o TikTok
          // DEVOLVE a tarifa em vez de cobrar — `fee_amount` vem POSITIVO. Guardar sempre o
          // módulo e subtrair fazia a conta errar por 2× a tarifa (3 pedidos da Girassol,
          // −36,90 no total). Conferido nos três: −39,90 + 6,39 = −33,51 = o repasse.
          const feeCru = _n(t.fee_amount);
          const tarifaCredito = feeCru > 0;                     // crédito, não cobrança
          const tarifa = Math.abs(feeCru);                      // sempre positiva pro dashboard
          const freteLiq = _n(t.shipping_cost_amount);          // negativo = custo · positivo = sobrou
          const repasse = _n(t.settlement_amount);
          // a identidade usa o SINAL ORIGINAL: cobrança abate, devolução soma
          const dif = Math.round((receita + feeCru + freteLiq + _n(t.adjustment_amount) - repasse) * 100) / 100;
          if (Math.abs(dif) >= 0.01) sobra++;
          if (!guardado.pedidos[sn]) novos++;
          // Codex (P2): o mesmo `order_id` volta em transações posteriores (reembolso,
          // ajuste). Como a gravação era cega, a ÚLTIMA vencia — e o backfill passaria a usar
          // a tarifa do estorno como se fosse a da venda. Agora: a transação de VENDA (`ORDER`)
          // manda; as demais entram só como ajuste acumulado, sem apagar a venda.
          const tipoT = String(t.type || '').toUpperCase();
          const jaTem = guardado.pedidos[sn];
          // Codex (P2, 2ª rodada): se a VENDA é mais antiga que a janela, o estorno chegava
          // sozinho e virava a entrada do pedido — o backfill leria a tarifa dele como se
          // fosse a da venda. Transação que não é ORDER nunca vira entrada canônica.
          /* o número do lançamento; o que vier sem número fica pela posição dele no extrato */
          const chaveAj = String(t.id || t.adjustment_id || '').trim() || (id + '#' + (++semNumero));
          if (!jaTem && tipoT !== 'ORDER') {
            // Codex (#126): o estorno também traz tarifa DEVOLVIDA (fee positivo). Guardar
            // só um booleano no registro canônico não bastava — o crédito tem que ser
            // ACUMULADO, senão o resumo segue cobrando a tarifa cheia da venda.
            guardado.pedidos[sn] = refazerSomas({ order_id: sn, tipo: tipoT, so_ajuste: true, aj: { [chaveAj]: lancamentoDe(t, feeCru, tipoT) },
              tarifa: 0, receita: 0, frete_liquido: 0, repasse: 0, confere: 0,
              criado_em: t.order_create_time || null, liquidado_em: quando || null });
            continue;
          }
          // Codex (P2): com DOIS ajustes órfãos, o segundo passava por cima do primeiro e
          // virava entrada canônica com tarifa positiva. Registro `so_ajuste` também é protegido.
          if (jaTem && tipoT !== 'ORDER') {
            // Codex (P2): guardar só o settlement descartava o reembolso ao cliente, o frete
            // da devolução e a taxa administrativa — e o resumo somava `reembolso_cliente` da
            // VENDA, que é zero. Agora o estorno soma nos campos certos da venda.
            // Codex (#126): AQUI era o buraco — a venda já tinha registro, então o estorno caía
            // neste ramo e o crédito de tarifa nunca chegava ao pedido. O resumo seguia
            // cobrando a tarifa cheia mesmo depois de o TikTok devolver.
            // 30/12 (formato 3): vale pra venda e pro registro que só tem ajuste — o lançamento entra pelo número dele, e as somas são refeitas.
            comLancamentos(jaTem).aj[chaveAj] = lancamentoDe(t, feeCru, tipoT);
            refazerSomas(jaTem);
            continue;
          }
          guardado.pedidos[sn] = refazerSomas({
            order_id: sn, extrato_id: id, tipo: t.type || null,
            criado_em: t.order_create_time || null, liquidado_em: quando || null,
            receita, tarifa, tarifa_credito: tarifaCredito,
            frete_liquido: freteLiq, ajuste: _n(t.adjustment_amount), repasse,
            comissao_plataforma: Math.abs(_n(t.platform_commission_amount)),
            afiliado: Math.abs(_n(t.affiliate_commission_amount)) + Math.abs(_n(t.affiliate_partner_commission_amount)) + Math.abs(_n(t.affiliate_ads_commission_amount)),
            frete_real: Math.abs(_n(t.actual_shipping_fee_amount)),
            subsidio_frete: _n(t.platform_shipping_fee_discount_amount) + _n(t.shipping_cost_discount_amount),
            frete_pago_comprador: _n(t.customer_paid_shipping_fee_amount),
            venda_reembolso: Math.abs(_n(t.customer_refund_amount)),
            venda_frete_devolucao: _r2(Math.abs(_n(t.actual_return_shipping_fee_amount)) + Math.abs(_n(t.return_shipping_fee_amount))),
            venda_taxa_adm: Math.abs(_n(t.refund_administration_fee_amount)),
            desconto_plataforma: Math.abs(_n(t.platform_discount_amount)),
            confere: dif,                                       // 0 = identidade fechou
            // os estornos e ajustes que chegaram antes da venda continuam; da venda guardada no formato de antes, o que a regra de antes já mantinha (o ajuste)
            aj: !jaTem ? {} : jaTem.aj || (jaTem.so_ajuste ? comLancamentos(jaTem).aj : (Number(jaTem.ajustes_depois) ? { antigo: { tipo: null, s: Number(jaTem.ajustes_depois), tf: 0, rc: 0, fd: 0, ta: 0 } } : {})),
            tipos_antigos: (jaTem && jaTem.tipos_antigos) || undefined
          });
        }
        tk = (r2.corpo.data && r2.corpo.data.next_page_token) || '';
        if (!tk) break;
        /* 30/12 (Codex #2580): acabar as 20 páginas com mais por vir não é extrato lido — não conta como pronto, e a próxima rodada o relê (reler não soma de novo) */
        if (p2 === 19) { erro = erro || ('transactions ' + id + ': passou de 20 páginas e o TikTok diz que há mais'); falhouDetalhe = true; break; }
        await new Promise(r3 => setTimeout(r3, 200));
      }
      if (!falhouDetalhe) guardado.extratos[id] = regExtrato;   // só agora conta como pronto
      await new Promise(r3 => setTimeout(r3, 200));
    }
    token = (r.corpo.data && r.corpo.data.next_page_token) || '';
    if (!token || passouDaJanela) break;
    /* Codex #292 r2: truncamento só existe se a ÚLTIMA volta permitida terminar com página
       PENDENTE — quem fecha exatamente na 60 varreu tudo, e marcar antes tirava a cobertura
       de uma coleta boa. Aqui já sabemos que há token e que a janela não acabou. */
    if (volta === 59) truncou = true;
    await new Promise(r3 => setTimeout(r3, 250));
  }

  guardado.atualizado = new Date().toISOString();
  /* 30/08 (Codex #291 r4): guarda a JANELA que esta varredura cobriu. Sem isso, a cobertura
     era deduzida do registro mais antigo em cache — e como os mapas são mantidos entre
     rodadas, uma coleta de 270 dias hoje faria a de 120 de amanhã parecer cobrir 270. Aí um
     estorno lançado fora da janela nova passava batido com a tela dizendo "completo". */
  if (!erro) {
    guardado.ok_em = guardado.atualizado;
    /* Codex #292: varredura TRUNCADA pelo limite de páginas (60×50 = 3.000 extratos) sai
       sem erro — declarar cobertura nesse caso seria mentir sobre o que foi visto. */
    if (truncou) {
      guardado.varreu_desde = null; guardado.varreu_dias = null; guardado.truncou_paginas = true;
    } else {
      guardado.varreu_desde = new Date(desde * 1000).toISOString();   /* base do INÍCIO */
      guardado.varreu_dias = Number(total) || null;
      guardado.truncou_paginas = false;
    }
  }
  ctx.writeJson(arq(ctx, loja), guardado);
  return { ok: !erro, loja, dias_pedidos: total, paginas, migrados_do_formato_antigo: migrou, reconstrucao_nao_fechou: reconstrucaoNaoFechou, extratos_vistos: extratosVistos,
    pedidos_vistos: pedidosVistos, pedidos_novos: novos, nao_fecharam: sobra,
    guardados: Object.keys(guardado.pedidos).length, erro };
}

function resumoFinanceiro(ctx, loja, de, ate) {
  const g = ctx.readJson(arq(ctx, loja), { pedidos: {} });
  const ini = Date.parse(de + 'T00:00:00-03:00') / 1000, fim = Date.parse(ate + 'T23:59:59-03:00') / 1000;
  let receita = 0, tarifa = 0, frete = 0, repasse = 0, comissao = 0, afiliado = 0, reembolso = 0, n = 0, naoFechou = 0;
  for (const p of Object.values(g.pedidos || {})) {
    const t = Number(p.criado_em) || 0;
    if (!(t >= ini && t <= fim)) continue;
    n++;
    receita = Math.round((receita + p.receita) * 100) / 100;
    // tarifa devolvida entra NEGATIVA: é dinheiro de volta. Duas origens possíveis —
    // a própria transação veio como crédito (`tarifa_credito`), ou o estorno chegou depois
    // e foi acumulado em `tarifa_devolvida`.
    const tarifaLiq = (p.tarifa_credito ? -p.tarifa : p.tarifa) - (p.tarifa_devolvida || 0);
    tarifa = Math.round((tarifa + tarifaLiq) * 100) / 100;
    frete = Math.round((frete + p.frete_liquido) * 100) / 100;
    repasse = Math.round((repasse + p.repasse) * 100) / 100;
    comissao = Math.round((comissao + (p.comissao_plataforma || 0)) * 100) / 100;
    afiliado = Math.round((afiliado + (p.afiliado || 0)) * 100) / 100;
    reembolso = Math.round((reembolso + (p.reembolso_cliente || 0)) * 100) / 100;
    if (Math.abs(p.confere || 0) >= 0.01) naoFechou++;
  }
  return {
    pedidos: n, receita, tarifa, pct_tarifa: receita > 0 ? Math.round(tarifa / receita * 1000) / 10 : null,
    frete_liquido: frete, repasse, comissao_plataforma: comissao, afiliado, reembolso_cliente: reembolso,
    nao_fecharam: naoFechou,
    nota: 'tarifa do TikTok medida: R$ 2,00 fixo + 12% do valor (6% em platform_commission, 6% so dentro de fee_amount). frete_liquido negativo = custo, positivo = sobrou. Ticket baixo paga MUITO mais em %: 29,90 => 18,7% e 117,70 => 14,7%',
    atualizado: g.atualizado || null, coleta_ok_em: g.ok_em || null
  };
}

// ── DEVOLUÇÕES DO TIKTOK (16/08) ────────────────────────────────────────────────
// Fecha o canal: ML e Shopee já têm devolução com detalhe; o TikTok só tinha o
// financeiro. O endpoint é `/return_refund/202309/returns/search` (POST) — o comentário
// dizia `return_orders`, que é o caminho ERRADO (recusado pelo TikTok) e que a chamada já
// não usa; a conversa do Devoluções leu o nome antigo na mensagem de erro e achou que
// tinha sobrado chamada velha. Não sobrou: o que estava desatualizado era o texto.
// Como em todo o resto, isto NÃO inventa formato: guarda o que vier e o resumo usa só
// os campos confirmados. Se o TikTok mudar a estrutura, aparece em `sem_valor`.
async function coletarDevolucoesTikTok(ctx, loja, dias) {
  const total = Math.min(365, Math.max(1, Number(dias) || 60));
  const desde = Math.floor((Date.now() - total * 86400000) / 1000);
  const arqD = ctx.path.join(ctx.CACHE_DIR, '_tiktok_devolucoes_' + (loja || 'girassol') + '.json');
  const g = ctx.readJson(arqD, { devolucoes: {}, atualizado: null, ok_em: null });
  g.devolucoes = g.devolucoes || {};
  let vistas = 0, novas = 0, erro = null;
  /* 14/11 — PEGO NA MADRUGADA REAL (Girassol, 120 dias): no meio da varredura o TikTok respondeu "Too many requests" e a
     coleta DESISTIA na hora — a etapa da madrugada ficava em erro e as devoluções do dia sem atualizar. Limite de
     chamadas é passageiro: agora espera e pede a MESMA página de novo (5 s, depois 15 s, depois 30 s). Só desiste se
     continuar limitado depois disso, ou se já esperou vezes demais na mesma coleta (pra madrugada não ficar presa
     aqui) — e aí o erro diz que foi o limite e quantas vezes esperou. */
  const ESPERAS_LIMITE = Array.isArray(ctx.esperasLimiteMs) ? ctx.esperasLimiteMs : [5000, 15000, 30000];
  const MAX_ESPERAS_NA_COLETA = 12;
  const _limitado = (x) => !!x && (x.http === 429 || /too many requests/i.test(String((x.corpo && x.corpo.message) || '')));
  let esperasLimite = 0;
  // Codex (P1): o caminho certo é `/return_refund/202309/returns/search` (eu tinha escrito
  // `return_orders`, que o TikTok recusa) — e a busca aceita no máximo 30 DIAS por chamada.
  // Então varre em janelas de 30 dias; o cache já é por id, então repetir não duplica.
  const JANELA = 30 * 86400;
  const agora = Math.floor(Date.now() / 1000);
  const janelas = [];
  for (let ini = desde; ini < agora; ini += JANELA) janelas.push([ini, Math.min(ini + JANELA, agora)]);
  for (const [jIni, jFim] of janelas) {
   let token = '';
   for (let v = 0; v < 60; v++) {
    const params = { page_size: '50' };
    if (token) params.page_token = token;
    let r = null;
    try {
      for (let t = 0; ; t++) {
        r = await ctx.chamar('/return_refund/202309/returns/search', params,
          { metodo: 'POST', body: { create_time_ge: jIni, create_time_lt: jFim } }, loja);   // Codex (P1): o limite superior é `lt`, não `le` — com `le` o filtro é recusado
        if (!_limitado(r) || t >= ESPERAS_LIMITE.length || esperasLimite >= MAX_ESPERAS_NA_COLETA) break;
        esperasLimite++;
        await new Promise(r2 => setTimeout(r2, ESPERAS_LIMITE[t]));
      }
    } catch (e) { erro = String(e.message || e).slice(0, 160); break; }
    if (!r || !r.ok || !r.corpo || r.corpo.code !== 0) {
      erro = 'returns/search: ' + ((r && r.corpo && r.corpo.message) || ('HTTP ' + (r && r.http))) +
        (_limitado(r) ? ' — limite de chamadas do TikTok (esperei ' + esperasLimite + ' vez(es) e continuou)' : '');
      break;
    }
    const lista = (r.corpo.data && (r.corpo.data.return_orders || r.corpo.data.returns || r.corpo.data.refund_orders)) || [];
    if (!lista.length) break;
    for (const d of lista) {
      const id = String(d.return_id || d.refund_id || d.return_order_id || '').trim();
      if (!id) continue;
      vistas++;
      if (!g.devolucoes[id]) novas++;
      const _ant = g.devolucoes[id];
      const _novo = {
        id, order_id: String(d.order_id || '').trim() || null,
        tipo: d.return_type || d.refund_type || null,
        status: d.return_status || d.refund_status || null,
        motivo: d.return_reason || d.refund_reason || null,
        motivo_texto: d.return_reason_text || null,
        // Codex (P1): o valor vem como objeto { currency, value } — sem ler `.value`, TODA
        // devolução era guardada com valor 0 e o resumo diria que nada foi reembolsado.
        valor: _n((d.refund_amount && (d.refund_amount.value || d.refund_amount.refund_total || d.refund_amount.total)) || d.refund_total || 0),
        /* 29/08 — FRETE DA DEVOLUÇÃO QUE SAI DO BOLSO DA LOJA. A API sempre mandou (a sonda
           mostrou R$ 10,86 e R$ 12,84 em dois casos reais) e nós NUNCA líamos: esse custo
           não aparecia em diagnóstico nenhum. Vem como LISTA de objetos por moeda. */
        frete_devolucao_vendedor: (function () {
          const arr = Array.isArray(d.shipping_fee_amount) ? d.shipping_fee_amount : [];
          let s = 0;
          for (const f of arr) s += Math.abs(_n(f && f.seller_paid_return_shipping_fee));
          return Math.round(s * 100) / 100;
        })(),
        frete_devolucao_plataforma: (function () {
          const arr = Array.isArray(d.shipping_fee_amount) ? d.shipping_fee_amount : [];
          let s = 0;
          for (const f of arr) s += Math.abs(_n(f && f.platform_paid_return_shipping_fee));
          return Math.round(s * 100) / 100;
        })(),
        criado_em: Number(d.create_time) || null, atualizado_em: Number(d.update_time) || null,
        /* Codex (P2, PR#155 r6): o corte em 40 fazia a rota de raio-X responder que um campo NÃO
           existe quando ele só estava além do corte — e a pergunta que ela existe pra responder é
           justamente "a API manda campo de rastreio da reversa?". Guardo a lista inteira; são
           nomes de campo, não valores, então o peso é desprezível. */
        cru_campos: Object.keys(d)
      };
      /* Codex #746: a coleta reescrevia o registro inteiro e JOGAVA FORA a linha do tempo (`eventos`) já buscada — e a
         etapa da linha do tempo só busca 40 por vez: com mais de 40 devoluções na janela, todo dia refazia as mesmas 40 e
         o resto nunca ganhava linha do tempo. Agora a linha do tempo fica enquanto a devolução NÃO MUDOU (mesmo
         update_time do TikTok); mudou, cai — e é buscada de novo, com o que aconteceu. */
      if (_ant && _ant.eventos && _ant.atualizado_em === _novo.atualizado_em) _novo.eventos = _ant.eventos;
      g.devolucoes[id] = _novo;
    }
    token = (r.corpo.data && r.corpo.data.next_page_token) || '';
    if (!token) break;
    // Codex (P2): sair do laço com token ainda válido = lista truncada. Publicar isso como
    // sucesso seria devolver resumo incompleto sem avisar.
    if (v === 59) { erro = 'lista de devoluções TRUNCADA numa janela de 30 dias (mais de 3.000)'; break; }
    await new Promise(r2 => setTimeout(r2, 250));
   }
   if (erro) break;
   await new Promise(r2 => setTimeout(r2, 300));
  }
  g.atualizado = new Date().toISOString();
  if (!erro) {
    g.ok_em = g.atualizado;
    /* Codex #292: usa o `desde` calculado no INÍCIO da varredura, não Date.now() no fim —
       numa coleta longa o recálculo faria a janela declarada ficar menor que a pedida. */
    g.varreu_desde = new Date(desde * 1000).toISOString();
    g.varreu_dias = Number(total) || null;
  }
  ctx.writeJson(arqD, g);
  return { ok: !erro, loja, dias_pedidos: total, vistas, novas, guardadas: Object.keys(g.devolucoes).length, esperas_por_limite: esperasLimite, erro };
}

function resumoDevolucoesTikTok(ctx, loja, de, ate) {
  const arqD = ctx.path.join(ctx.CACHE_DIR, '_tiktok_devolucoes_' + (loja || 'girassol') + '.json');
  const g = ctx.readJson(arqD, { devolucoes: {} });
  const ini = Date.parse(de + 'T00:00:00-03:00') / 1000, fim = Date.parse(ate + 'T23:59:59-03:00') / 1000;
  const porMotivo = {}, porStatus = {};
  let n = 0, valor = 0, semValor = 0;
  const lista = [];
  let canceladas = 0;
  for (const d of Object.values(g.devolucoes || {})) {
    const t = Number(d.criado_em) || 0;
    if (!(t >= ini && t <= fim)) continue;
    porStatus[d.status || '?'] = (porStatus[d.status || '?'] || 0) + 1;
    // Codex (P2): devolução CANCELADA não devolveu dinheiro nenhum — somar o valor dela
    // inflaria o prejuízo. Mesma regra que a Shopee já aplica. Ela continua no por_status.
    if (/CANCEL/i.test(String(d.status || ''))) { canceladas++; continue; }
    n++;
    valor = Math.round((valor + _n(d.valor)) * 100) / 100;
    if (!_n(d.valor)) semValor++;
    porMotivo[d.motivo || 'sem motivo'] = (porMotivo[d.motivo || 'sem motivo'] || 0) + 1;
    lista.push({ id: d.id, order_id: d.order_id, status: d.status, motivo: d.motivo, texto: d.motivo_texto, valor: _n(d.valor) });
  }
  return { quantidade: n, valor_devolvido: valor, sem_valor: semValor, canceladas_fora_da_conta: canceladas,
    por_motivo: porMotivo, por_status: porStatus,
    maiores: lista.sort((a, b) => b.valor - a.valor).slice(0, 20),
    atualizado: g.atualizado || null, coleta_ok_em: g.ok_em || null };
}

module.exports = { coletarFinanceiro, resumoFinanceiro, coletarDevolucoesTikTok, resumoDevolucoesTikTok };

/* ─────────────────────────────────────────────────────────────────────────────
   COLETOR POR EMPRESA (fatia 6 da desduplicação, 13/09/2026).

   Este wrapper vivia copiado nos dois checkouts e a ÚNICA diferença entre as
   cópias era a palavra 'amb' / 'girassol' — o caso mais puro da regra da casa
   (peça nova nasce com a empresa como parâmetro). Copiado, ele obrigava a
   lembrar de mexer nos dois lados a cada conserto; aqui, empresa nova só passa
   a chave.

   Continua sem conhecer o mundo: quem entrega o módulo do TikTok e o acesso ao
   disco é o chamador, o que também deixa isto testável sem token nenhum.
   ──────────────────────────────────────────────────────────────────────────── */
function criarColetorDaEmpresa(empresa, deps) {
  if (!empresa) throw new Error('lib/tiktok-financeiro: empresa é obrigatória no coletor');
  /* Codex #395 (P1): a coleta entra por INJEÇÃO (com o padrão apontando pra função deste
     módulo). Antes, o teste tentava trocar o export pra espiar a chamada e não trocava
     nada — a função interna é chamada direto —, então aquele trecho não provava coisa
     alguma. Agora dá pra provar o que importa: que a EMPRESA chega certa na coleta. */
  const { carregarTikTok, fs, path, coletar } = deps || {};
  const coletarFn = typeof coletar === 'function' ? coletar : coletarFinanceiro;
  if (typeof carregarTikTok !== 'function') throw new Error('lib/tiktok-financeiro: falta a dependência carregarTikTok');
  return async function coletarFinanceiroTikTok(dias) {
    let tk = null;
    try { tk = carregarTikTok(); } catch (e) { return { ok: true, pulado: 'módulo do TikTok indisponível', pedidos_novos: 0, guardados: 0 }; }
    if (!tk || typeof tk.chamar !== 'function' || !tk.lerToken || !tk.lerToken(empresa)) {
      return { ok: true, pulado: 'TikTok não conectado nesta empresa', pedidos_novos: 0, guardados: 0 };
    }
    const ctxFin = {
      CACHE_DIR: process.env.TIKTOK_CACHE_DIR || '/data', path,
      readJson: (a, p) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return p; } },
      writeJson: (a, v) => { try { fs.mkdirSync(path.dirname(a), { recursive: true }); } catch (e) {} require('./escrita-atomica').gravarAtomico(a, JSON.stringify(v, null, 2)); },
      chamar: tk.chamar,
    };
    return coletarFn(ctxFin, empresa, dias || 35, {});
  };
}

module.exports.criarColetorDaEmpresa = criarColetorDaEmpresa;
