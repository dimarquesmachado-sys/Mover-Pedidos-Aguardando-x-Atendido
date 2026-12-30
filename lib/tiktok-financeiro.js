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

/* ─────────────────────────────────────────────────────────────────────────────
   30/12/2026 — FORMATO 3: CADA LINHA DO EXTRATO FICA GUARDADA NO PEDIDO (`lanc`), E O RESTO É CONTA.
   O dono, sobre as devoluções no financeiro: "Nao da pra fazer no achismo. Tem.q ser no centavo, real, com prova e conferência".

   O que estava errado (Codex #2569 e #2580, e a conversa "auditoria do Codex + conector de leitura", que mediu no dado real):
   · o reembolso de uma venda vem noutro extrato COM O MESMO TIPO DA VENDA (`ORDER`), com a receita negativa — e a gravação punha uma linha por cima
     da outra: ficava guardada só a última lida (o reembolso no lugar da venda, ou, numa coleta do zero, a venda no lugar do reembolso);
   · o extrato relido (página que falhou, &refazer=1) somava o mesmo ajuste de novo;
   · o 1º estorno de uma venda mais velha que o extrato não guardava o reembolso ao comprador.

   Agora cada linha entra pela chave dela (o extrato + o número do lançamento; sem número, a posição no extrato): reler põe a mesma linha no mesmo
   lugar, e a ordem da leitura não muda nada. Os campos de sempre do pedido são refeitos a partir das linhas (`derivar`):
   · A VENDA são as linhas `ORDER` de receita POSITIVA (somadas, se houver mais de uma): receita, tarifa, frete, repasse, comissão…
   · todo o resto (o `ORDER` de receita negativa ou zero, REFUND, ajuste) é o DEPOIS: `ajustes_depois` (a soma dos repasses delas), `tarifa_devolvida`;
   · `reembolso_cliente`, `frete_devolucao` e `taxa_adm_reembolso` somam o que TODAS as linhas trazem; `receita_estornada` é a receita que as linhas
     de depois tiraram (o valor da venda desfeito, quando o reembolso ao comprador não vem escrito na linha), e `reembolso_incompleto` diz que alguma
     dessas linhas veio sem o reembolso escrito (a soma dele não é a conta inteira);
   · sem nenhuma linha de venda, o pedido é `so_ajuste` (a venda é mais velha que o extrato lido).
   ───────────────────────────────────────────────────────────────────────────── */
const FORMATO = 3, TENTATIVAS_RECONSTRUIR = 3;
const _r2 = (v) => Math.round(v * 100) / 100;
const _abs = (v) => Math.abs(_n(v));
const ehVenda = (l) => l.tipo === 'ORDER' && l.receita > 0;
const CAMPOS_DA_VENDA = ['order_id', 'extrato_id', 'tipo', 'criado_em', 'liquidado_em', 'receita', 'tarifa', 'tarifa_credito', 'frete_liquido', 'ajuste', 'repasse', 'comissao_plataforma', 'afiliado',
  'frete_real', 'subsidio_frete', 'frete_pago_comprador', 'desconto_plataforma', 'confere', 'tipos_vistos'];

function linhaDe(t, extratoId, quando) {
  const receita = _n(t.revenue_amount), fee = _n(t.fee_amount), frete = _n(t.shipping_cost_amount), ajuste = _n(t.adjustment_amount), repasse = _n(t.settlement_amount);
  return { x: extratoId, q: quando || null, tipo: String(t.type || '').toUpperCase(), criado: t.order_create_time || null,
    // 18/08 — ACHADO pelo /tiktok/nao-fecharam: em ESTORNO (receita negativa) o TikTok DEVOLVE a tarifa em vez de cobrar — `fee_amount` vem POSITIVO.
    // Por isso a linha guarda a tarifa com o SINAL ORIGINAL (cobrança negativa, devolução positiva), e a identidade usa esse sinal.
    receita, fee, frete, ajuste, repasse, dif: _r2(receita + fee + frete + ajuste - repasse),   // dif 0 = a identidade fechou
    comissao: _abs(t.platform_commission_amount), afiliado: _r2(_abs(t.affiliate_commission_amount) + _abs(t.affiliate_partner_commission_amount) + _abs(t.affiliate_ads_commission_amount)),
    frete_real: _abs(t.actual_shipping_fee_amount), subsidio: _r2(_n(t.platform_shipping_fee_discount_amount) + _n(t.shipping_cost_discount_amount)),
    frete_comprador: _n(t.customer_paid_shipping_fee_amount), desconto: _abs(t.platform_discount_amount),
    rc: _abs(t.customer_refund_amount), fd: _r2(_abs(t.actual_return_shipping_fee_amount) + _abs(t.return_shipping_fee_amount)), ta: _abs(t.refund_administration_fee_amount) };
}

/* os campos do pedido, refeitos a partir das linhas dele */
function derivar(p) {
  const porData = (a, b) => (a.q || 0) - (b.q || 0), l = Object.values(p.lanc).sort(porData), vendas = l.filter(ehVenda), depois = l.filter((x) => !ehVenda(x));
  const soma = (ls, k) => _r2(ls.reduce((s, x) => s + (Number(x[k]) || 0), 0)), criado = (l.find((x) => x.criado) || {}).criado || null;
  if (vendas.length) {
    const fee = soma(vendas, 'fee');
    delete p.so_ajuste;
    Object.assign(p, { extrato_id: vendas[0].x, tipo: 'ORDER', criado_em: criado, liquidado_em: vendas[0].q,
      receita: soma(vendas, 'receita'), tarifa: Math.abs(fee), tarifa_credito: fee > 0, frete_liquido: soma(vendas, 'frete'), ajuste: soma(vendas, 'ajuste'), repasse: soma(vendas, 'repasse'),
      comissao_plataforma: soma(vendas, 'comissao'), afiliado: soma(vendas, 'afiliado'), frete_real: soma(vendas, 'frete_real'), subsidio_frete: soma(vendas, 'subsidio'),
      frete_pago_comprador: soma(vendas, 'frete_comprador'), desconto_plataforma: soma(vendas, 'desconto'), confere: soma(vendas, 'dif') });
  } else {
    // Codex (P2, 2ª rodada): se a VENDA é mais antiga que a janela, o estorno chegava sozinho e virava a entrada do pedido — o backfill leria a
    // tarifa dele como se fosse a da venda. O que não é a venda nunca vira entrada canônica.
    Object.assign(p, { tipo: depois[0].tipo || p.tipo || null, so_ajuste: true, tarifa: 0, receita: 0, frete_liquido: 0, repasse: 0, confere: 0, criado_em: criado, liquidado_em: depois[0].q });
  }
  // Codex (#126): o estorno também traz tarifa DEVOLVIDA (fee positivo): o crédito tem que ser SOMADO, senão o resumo segue cobrando a tarifa cheia.
  p.ajustes_depois = soma(depois, 'repasse'); p.tarifa_devolvida = _r2(depois.reduce((s, x) => s + Math.max(0, Number(x.fee) || 0), 0));
  p.receita_estornada = _r2(depois.reduce((s, x) => s + Math.max(0, -(Number(x.receita) || 0)), 0));
  /* (Codex #2580) alguma linha tirou receita e não disse quanto voltou pro comprador: a soma do reembolso não é a conta inteira */
  p.reembolso_incompleto = depois.some((x) => Number(x.receita) < 0 && !(Number(x.rc) > 0));
  p.reembolso_cliente = soma(l, 'rc'); p.frete_devolucao = soma(l, 'fd'); p.taxa_adm_reembolso = soma(l, 'ta');
  p.tipos_vistos = Array.from(new Set((p.tipos_antigos || []).concat(l.map((x) => x.tipo)))).filter(Boolean);
  return p;
}

/* o pedido guardado no formato de antes (os campos, sem as linhas) que recebe uma linha nova: o que ele tinha vira linha ("antigo": a entrada dele;
   "antigo_depois": os ajustes somados), pra continuar na conta — sem isso, refazer os campos apagaria o que estava guardado */
function comLinhas(p) {
  if (p.lanc) return p;
  const n = (k) => Number(p[k]) || 0, tipo = String(p.tipo || '').toUpperCase(), z = { x: null, q: null, tipo: null, criado: p.criado_em || null, receita: 0, fee: 0, frete: 0, ajuste: 0, repasse: 0, dif: 0,
    comissao: 0, afiliado: 0, frete_real: 0, subsidio: 0, frete_comprador: 0, desconto: 0, rc: 0, fd: 0, ta: 0 };
  p.tipos_antigos = (p.tipos_vistos || []).slice(); p.lanc = {};
  if (!p.so_ajuste) p.lanc.antigo = Object.assign({}, z, { x: p.extrato_id || null, q: p.liquidado_em || null, tipo, receita: n('receita'), fee: p.tarifa_credito ? n('tarifa') : -n('tarifa'), frete: n('frete_liquido'),
    ajuste: n('ajuste'), repasse: n('repasse'), dif: n('confere'), comissao: n('comissao_plataforma'), afiliado: n('afiliado'), frete_real: n('frete_real'), subsidio: n('subsidio_frete'),
    frete_comprador: n('frete_pago_comprador'), desconto: n('desconto_plataforma') });
  /* o reembolso, o frete de devolução e a taxa que o guardado somava não dizem de qual linha vieram: ficam com o depois (a linha da venda, se o extrato
     dela for relido, é trocada pela de verdade — e o que veio depois dela não pode ir junto) */
  if (p.so_ajuste || n('ajustes_depois') || n('tarifa_devolvida') || n('reembolso_cliente') || n('frete_devolucao') || n('taxa_adm_reembolso')) p.lanc.antigo_depois = Object.assign({}, z, {
    q: p.so_ajuste ? p.liquidado_em || null : null, tipo: p.so_ajuste ? tipo : null, fee: n('tarifa_devolvida'), repasse: n('ajustes_depois'), rc: n('reembolso_cliente'), fd: n('frete_devolucao'), ta: n('taxa_adm_reembolso') });
  return p;
}

/* A RECONSTRUÇÃO do arquivo guardado no formato de antes: lê tudo de novo, num rascunho vazio, desde o extrato mais velho já lido, e só vale se fechar
   INTEIRA — a varredura sem erro, sem estourar páginas (as dos extratos e as de cada extrato), e com TODO extrato que já estava lido relido de novo
   (Codex #2580: com um faltando, não dá pra saber de qual pedido ele era). O que fica do guardado, marcado `formato_antigo` (não é a conta inteira):
   · o pedido que a releitura não trouxe: como estava;
   · a VENDA guardada (receita positiva) que não foi relida — o extrato dela é mais velho que tudo que se releu: fica a linha da venda guardada COM as
     linhas relidas (Codex #2580: nem o estorno relido apaga a venda, nem a venda guardada joga fora o que foi relido, nem entra duas vezes o que o
     guardado já tinha somado). Os ajustes somados de antes saem: vieram de extratos que estavam no índice, e todos foram relidos, linha a linha.
   → { ok: true, arquivo, resultado } | { ok: false, porque } */
/* a linha da VENDA de um pedido guardado pela regra de antes (receita positiva), sem o que veio depois dela; null = o guardado não tem venda */
function vendaGuardada(p) {
  if (!p || typeof p !== 'object') return null;
  let l = null;
  if (p.lanc) l = p.lanc.antigo || null;
  else if (!p.so_ajuste) { const so = {}; for (const k of CAMPOS_DA_VENDA) if (k in p) so[k] = p[k]; l = comLinhas(so).lanc.antigo; }
  return l && ehVenda(l) ? Object.assign({}, l) : null;   /* a linha "antigo" é só a venda: o que o guardado somava de depois fica em "antigo_depois" */
}

async function reconstruir(ctx, loja, antigo, pedidos) {
  const agora = Math.floor(Date.now() / 1000), quandos = Object.values(antigo.extratos).map((x) => Number(x && x.quando) || 0).filter((q) => q > 0);
  /* a janela: até o extrato mais velho já lido, e nunca menos que a que a rodada pediu (Codex #2580: a reconstrução que fecha é a coleta da rodada) */
  const dias = Math.max(Number(pedidos) || 0, quandos.length ? Math.ceil((agora - Math.min(...quandos)) / 86400) + 2 : 400);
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
    if (!novo) { rascunho.pedidos[sn] = Object.assign({}, p, { formato_antigo: true }); mantidos++; continue; }
    /* a venda guardada NÃO foi relida quando o extrato dela não está entre os relidos, ou (sem saber o extrato dela) quando a releitura só achou o depois.
       Aí ela fica, como UMA linha, junto das linhas relidas — e só ela: as outras linhas que o guardado tinha (a coleta de sempre, numa tentativa que não
       fechou, pode ter posto nele outra parte da venda ou os ajustes somados de antes) vieram de extratos do índice, e todos foram relidos (Codex #2580) */
    const venda = vendaGuardada(p);
    if (!venda || (venda.x ? !!rascunho.extratos[venda.x] : !novo.so_ajuste)) continue;
    rascunho.pedidos[sn] = derivar({ order_id: sn, lanc: Object.assign({ antigo: venda }, novo.lanc), tipos_antigos: (p.tipos_antigos || p.tipos_vistos || []).slice(), formato_antigo: true }); mantidos++;
  }
  /* até onde a reconstrução leu: o extrato mais velho que isso que aparecer depois é da época do guardado (ver `antigo_depois`, na coleta) */
  rascunho.reconstruido_ate = Object.values(rascunho.extratos).reduce((m, x) => Math.max(m, Number(x && x.quando) || 0), 0) || null;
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
  // resolve sozinho.
  /* 30/12/2026: a troca pro formato 3 é uma RECONSTRUÇÃO (`reconstruir`, acima) — os campos guardados não dizem de qual linha vieram, então reler por
     cima deles não conserta. Fechou inteira: o arquivo é trocado e a rodada acaba aqui. Não fechou: o guardado fica como estava, a coleta de sempre
     segue nele (as linhas novas já entram pela chave), e a reconstrução é tentada de novo nas próximas rodadas, até 3 vezes. */
  const refazer = Boolean(opts && opts.refazer);
  let migrou = 0, reconstrucaoNaoFechou = null;
  if (Number(guardado.formato || 1) < FORMATO && !(opts && opts._rascunho)) {
    if (!Object.keys(guardado.pedidos).length && !Object.keys(guardado.extratos).length) guardado.formato = FORMATO;
    else if (refazer || (Number((guardado.reconstrucao || {}).tentativas) || 0) < TENTATIVAS_RECONSTRUIR) {
      const rec = await reconstruir(ctx, loja, guardado, total);
      if (rec.ok) { ctx.writeJson(arq(ctx, loja), rec.arquivo); return rec.resultado; }
      /* (Codex #2580) reler tudo (&refazer=1) por cima de um guardado do formato de antes somaria de novo o que ele já tem somado: nesse arquivo, reler
         tudo É a reconstrução — pedida à mão, é tentada mesmo depois das 3 vezes, e se não fechar nada é mexido */
      if (refazer) return { ok: false, loja, dias_pedidos: total, paginas: 0, migrados_do_formato_antigo: 0, reconstrucao_nao_fechou: rec.porque, extratos_vistos: 0, pedidos_vistos: 0, pedidos_novos: 0, nao_fecharam: 0,
        guardados: Object.keys(guardado.pedidos).length, erro: 'o guardado ainda está no formato de antes e a reconstrução não fechou (' + rec.porque + '): nada foi relido' };
      reconstrucaoNaoFechou = rec.porque;
      guardado.reconstrucao = { tentativas: (Number((guardado.reconstrucao || {}).tentativas) || 0) + 1, porque: rec.porque, em: new Date().toISOString() };
    }
  }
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
      let tk = '', semNumero = 0; const escritas = new Map(), antes = new Map();   /* as linhas que ESTA leitura do extrato pôs em cada pedido, e como cada um estava antes dela */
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
          /* 30/12 (formato 3): a linha entra no pedido pela chave dela, e os campos do pedido são refeitos — ver o cabeçalho de `linhaDe`/`derivar` */
          const linha = linhaDe(t, id, quando);
          if (Math.abs(linha.dif) >= 0.01) sobra++;
          let p = guardado.pedidos[sn];
          if (!antes.has(sn)) antes.set(sn, p ? JSON.stringify(p) : null);   /* como o pedido estava antes deste extrato */
          if (!p) { novos++; p = guardado.pedidos[sn] = { order_id: sn, lanc: {} }; }
          const linhas = comLinhas(p).lanc;
          /* (Codex #2580) a linha "antigo" é a venda guardada de um extrato que não tinha sido relido: chegou linha DESSE extrato, ele foi relido — a de
             verdade toma o lugar dela (as duas juntas seriam a venda duas vezes); sem mais nada do formato de antes, o pedido é a conta inteira */
          const chave = id + ':' + (String(t.id || t.adjustment_id || '').trim() || '#' + (++semNumero));
          const eraEla = !!(linhas.antigo && linhas.antigo.x && String(linhas.antigo.x) === id);   /* esta linha é a que estava guardada como a entrada do pedido */
          if (eraEla) delete linhas.antigo;
          /* (a conferência da outra conversa, no #2580) o que o guardado somava do DEPOIS (`antigo_depois`) veio de extratos que a reconstrução não releu.
             Quando um extrato DAQUELA época reaparece (ele é mais velho que o último que a reconstrução leu) e traz uma linha nova pro pedido, essa linha
             já estava dentro da soma guardada: sai de lá o que ela traz, pra não contar duas vezes. Zerou tudo, a soma guardada acabou. (O repasse e a
             tarifa da linha que era a ENTRADA do pedido estavam nela, não na soma: dela só saem o reembolso, o frete de devolução e a taxa.)
             O extrato novo (mais novo que a reconstrução) é coisa nova: soma por cima, sem tirar nada. */
          const d = linhas.antigo_depois;
          if (d && !(chave in linhas) && guardado.reconstruido_ate && quando && quando <= guardado.reconstruido_ate) {
            if (!ehVenda(linha) && !eraEla) { d.repasse = _r2(d.repasse - linha.repasse); d.fee = _r2(d.fee - Math.max(0, linha.fee)); }
            d.rc = _r2(Math.max(0, d.rc - linha.rc)); d.fd = _r2(Math.max(0, d.fd - linha.fd)); d.ta = _r2(Math.max(0, d.ta - linha.ta));
            if (!d.repasse && !d.fee && !d.rc && !d.fd && !d.ta) delete linhas.antigo_depois;
          }
          if (!linhas.antigo && !linhas.antigo_depois) delete p.formato_antigo;
          linhas[chave] = linha;
          if (!escritas.has(sn)) escritas.set(sn, new Set()); escritas.get(sn).add(chave);
          derivar(p);
        }
        tk = (r2.corpo.data && r2.corpo.data.next_page_token) || '';
        if (!tk) break;
        /* 30/12 (Codex #2580): acabar as 20 páginas com mais por vir não é extrato lido — não conta como pronto, e a próxima rodada o relê (reler não soma de novo) */
        if (p2 === 19) { erro = erro || ('transactions ' + id + ': passou de 20 páginas e o TikTok diz que há mais'); falhouDetalhe = true; break; }
        await new Promise(r3 => setTimeout(r3, 200));
      }
      /* (Codex #2580) O EXTRATO ENTRA INTEIRO OU NÃO ENTRA. Falhou no meio: cada pedido volta a como estava antes dele (a venda guardada que uma linha
         dele trocou, as linhas de uma leitura de antes — nada se perde por uma leitura que não terminou), e a próxima rodada o relê.
         Lido inteiro: o que o pedido tem deste extrato é o que esta leitura escreveu — a linha dele que ela não escreveu é de uma leitura de antes (a
         linha sem número fica pela POSIÇÃO, e a posição pode mudar de uma leitura pra outra), e sai: ficar com as duas seria a mesma linha duas vezes */
      if (falhouDetalhe) for (const [sn, como] of antes) { if (como === null) { delete guardado.pedidos[sn]; novos--; } else guardado.pedidos[sn] = JSON.parse(como); }
      else for (const [sn, chaves] of escritas) {
        const p = guardado.pedidos[sn]; let tirou = false;
        for (const k of Object.keys(p.lanc)) if (k.startsWith(id + ':') && !chaves.has(k)) { delete p.lanc[k]; tirou = true; }
        if (tirou) derivar(p);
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
