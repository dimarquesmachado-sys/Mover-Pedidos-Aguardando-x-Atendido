'use strict';

/**
 * lib/shopee-devolucoes.js — devoluções e carteira da Shopee, em UM lugar (31/08).
 *
 * Dívida nº 2 do docs/paridade-empresas.md, paga do mesmo jeito que a nº 1 (o escrow):
 * as duas funções viviam em cópia na Girassol e na AMB e estavam IDÊNTICAS byte a byte —
 * conferido antes de mexer. Iguais hoje porque foram consertadas à mão nas duas, uma de
 * cada vez; era questão de tempo até divergirem, como já aconteceu com o escrow (um campo
 * existia numa e não na outra, e o cálculo divergia em dinheiro sem ninguém ver).
 *
 * Extração, não reescrita: o corpo é o mesmo, com as duas únicas dependências de escopo
 * (readJson/writeJson) recebidas por ctx. A GOOD não tem Shopee, então não entra.
 *
 * Codex #310: eu tinha contado MAL as dependências — busquei por uma lista de nomes que eu
 * mesmo escrevi e deixei quatro de fora (ARQ_DEV, ARQ_CAR, _num, _dorme). A coleta quebraria
 * com ReferenceError na PRIMEIRA execução, em produção. Refiz o levantamento varrendo os
 * identificadores do corpo em vez de procurar o que eu esperava achar. Os utilitários puros
 * (_num, _dorme) passam a morar aqui; os caminhos de arquivo dependem do CACHE_DIR de cada
 * empresa e vêm por ctx.
 */

const { dividir } = require('./dividir-centavos');
const _num = v => { const n = Number(v); return isFinite(n) ? n : 0; };
const _dorme = ms => new Promise(r => setTimeout(r, ms));

async function coletarDevolucoes(ctx, dias, pedirAoSync) {
  const { readJson, writeJson, ARQ_DEV } = ctx;
  const total = Math.min(180, Math.max(1, Number(dias) || 45));
  const agora = Math.floor(Date.now() / 1000);
  const arq = readJson(ARQ_DEV(), { devolucoes: {}, atualizado: null });
  arq.devolucoes = arq.devolucoes || {};
  let novas = 0, vistas = 0, janelas = 0, erro = null;
  /* 15/12 (auditoria do Codex, A101/A104/A105 — o 1º PR da fila do dono, "Ok segue"):
     · A101: o serviço da Shopee só devolve a resposta CRUA da API (`resposta.response.return`, o que este leitor lê) com
       `cru=1`; sem ele a rota cai em outra, de outro formato, e esta coleta falhava em TODA noite ("sem resposta");
     · A104: as janelas eram [fim-15d+60, fim] — 59 s sem consulta entre uma e a próxima. A Shopee inclui as duas pontas:
       agora são [fim-15d+1, fim], e a seguinte termina no segundo antes (fim-15d);
     · A105: parar no teto de páginas com a Shopee dizendo que há mais era dado como cobertura completa — agora é erro. */
  for (let fim = agora; fim > agora - total * 86400; fim -= 15 * 86400) {
    const ini = Math.max(agora - total * 86400, fim - 15 * 86400 + 1);
    janelas++;
    for (let pag = 0; pag < 20; pag++) {
      const r = await pedirAoSync('devolucoes', { de: String(ini), ate: String(fim), page: String(pag), size: '50', cru: '1' });
      const resp = r && r.dados && r.dados.resposta && r.dados.resposta.response;
      if (!resp) { erro = erro || ('janela ' + ini + '-' + fim + ' pagina ' + pag + ': sem resposta'); break; }
      const lista = resp['return'] || [];
      for (const d of lista) {
        if (!d || !d.return_sn) continue;
        vistas++;
        if (!arq.devolucoes[d.return_sn]) novas++;
        arq.devolucoes[d.return_sn] = {
          return_sn: d.return_sn, order_sn: d.order_sn || null,
          refund_amount: _num(d.refund_amount), antes_do_desconto: _num(d.amount_before_discount),
          status: d.status || null, motivo: d.reason || null, motivo_texto: d.text_reason || null,
          criado_em: d.create_time || null, atualizado_em: d.update_time || null,
          precisa_logistica: !!d.needs_logistics, tipo: d.return_refund_type || null,
          // 14/08 — campos novos anunciados pela Shopee (vigentes a partir de 17/08/2026):
          // `is_partial_quantity_return` = o comprador devolveu só PARTE das unidades (comprou 3,
          // devolveu 1) · `is_refund_amount_adjusted` = o reembolso saiu MENOR que o máximo
          // reembolsável. Sem isso, toda devolução parecia total — e o card de devoluções por
          // SKU superestimava a quantidade que realmente voltou.
          devolucao_parcial: d.is_partial_quantity_return === true,
          reembolso_ajustado: d.is_refund_amount_adjusted === true,
          itens: (d.item || []).map(it => ({
            sku: it.variation_sku || it.item_sku || null, nome: it.name || null,
            qtd: _num(it.amount), preco: _num(it.item_price), devolvido: _num(it.refund_amount)
          }))
        };
      }
      if (!resp.more) break;
      if (pag === 19) { erro = erro || ('janela ' + ini + '-' + fim + ': passou de 20 páginas e a Shopee diz que há mais — coleta incompleta'); break; }
      await _dorme(300);
    }
    await _dorme(300);
  }
  arq.atualizado = new Date().toISOString();
  writeJson(ARQ_DEV(), arq);
  return { janelas, vistas, novas, guardadas: Object.keys(arq.devolucoes).length, erro };
}

async function coletarCarteira(ctx, dias, pedirAoSync) {
  const { readJson, writeJson, ARQ_CAR } = ctx;
  const total = Math.min(180, Math.max(1, Number(dias) || 30));
  const agora = Math.floor(Date.now() / 1000);
  const arq = readJson(ARQ_CAR(), { transacoes: {}, atualizado: null });
  arq.transacoes = arq.transacoes || {};
  let novas = 0, vistas = 0, janelas = 0, erro = null;
  for (let fim = agora; fim > agora - total * 86400; fim -= 15 * 86400) {
    const ini = Math.max(agora - total * 86400, fim - 15 * 86400 + 1);   /* 15/12 (A104): sem os 59 s entre as janelas */
    janelas++;
    for (let pag = 1; pag <= 40; pag++) {
      const r = await pedirAoSync('carteira', { de: String(ini), ate: String(fim), page: String(pag), size: '100' });
      const resp = r && r.dados && r.dados.resposta && r.dados.resposta.response;
      const lista = (resp && resp.transaction_list) || [];
      if (!resp) { erro = erro || ('janela ' + ini + '-' + fim + ' pagina ' + pag + ': sem resposta'); break; }
      for (const x of lista) {
        if (!x || x.transaction_id == null) continue;
        vistas++;
        const id = String(x.transaction_id);
        if (!arq.transacoes[id]) novas++;
        arq.transacoes[id] = {
          id, tipo: x.transaction_type || null, valor: _num(x.amount),
          entra_ou_sai: x.money_flow || null, quando: x.create_time || null,
          order_sn: x.order_sn || null, refund_sn: x.refund_sn || null,
          descricao: x.description || null, aba: x.transaction_tab_type || null,
          taxa: _num(x.transaction_fee), saldo_depois: x.current_balance == null || x.current_balance === '' ? null : _num(x.current_balance), status: x.status || null
        };
      }
      if (!lista.length) break;
      /* 15/12 (A105): o teto de 40 páginas com a última cheia não prova que acabou — sem isso o ok_em (a prova de cobertura
         da conciliação) avançava com transações de fora */
      if (pag === 40 && resp.more !== false && lista.length >= 100) { erro = erro || ('janela ' + ini + '-' + fim + ': passou de 40 páginas e pode haver mais — coleta incompleta'); break; }
      await _dorme(300);
    }
    await _dorme(300);
  }
  arq.atualizado = new Date().toISOString();
  // 14/08 (Codex): `atualizado` era gravado mesmo com falha, e a conciliação passou a
  // tratá-lo como prova de cobertura. `ok_em` só avança quando a coleta terminou SEM erro.
  /* 23/12 (Codex #1581): e DESDE quando ela está inteira (`ok_desde`) — a data da transação mais velha não serve (dia sem movimento não é dia
     sem coleta). Emenda com a coleta boa de antes só se não ficou buraco entre as duas. O arquivo de antes desta marca não prova nada: a transação
     guardada pode ter vindo de rodada que falhou — vale só o que esta rodada perguntou */
  if (!erro) {
    const ini = new Date((agora - total * 86400) * 1000).toISOString(), antes = arq.ok_ate || arq.ok_em || null;
    arq.ok_desde = antes && antes >= ini && arq.ok_desde && arq.ok_desde < ini ? arq.ok_desde : ini;
    arq.ok_em = arq.atualizado;
    arq.ok_ate = new Date(agora * 1000).toISOString();   /* até onde se PERGUNTOU (o começo da rodada), não quando ela acabou */
  }
  writeJson(ARQ_CAR(), arq);
  return { janelas, vistas, novas, guardadas: Object.keys(arq.transacoes).length, erro, desde: arq.ok_desde || null };
}

/* DE QUEM É CADA DÉBITO DE DEVOLUÇÃO DA CARTEIRA (morava no resumo da Shopee, lib/checkout/shopee-empresa). As regras que já valiam:
   · só entram os tipos de DEVOLUÇÃO: "qualquer negativo do pedido" faria o relatório absorver um ajuste de meses atrás que não tem nada a ver
     (ESCROW_VERIFIED_MINUS é correção de repasse) — Codex PR#76, 2ª rodada;
   · a conta olha a carteira INTEIRA e todas as devoluções do pedido, antes do recorte de período: o débito cai em dia diferente do da abertura, e dois
     relatórios de 1 dia não podem dar, cada um, o débito inteiro — Codex PR#76, 3ª rodada;
   · com o `refund_sn`, o débito é daquela devolução; sem ele, é do pedido: da devolução única, ou dividido entre as que não têm débito próprio.
   28/12/2026 (auditoria do Codex, ficha A106): a CANCELADA não recebe parte nenhuma. Ela entrava na divisão e só saía depois, na soma: de um débito de
   R$ 10 com uma aceita e uma cancelada, metade sumia. A divisão é em centavos e fecha (R$ 10 em três: 3,33 + 3,33 + 3,34), e o débito que não é de
   nenhuma volta em `semDevolucao`, com o porquê — o que foi distribuído mais isso é sempre o que a Shopee debitou.
   → { porDevolucao: Map(return_sn → R$), semDevolucao: [{ order_sn, refund_sn, valor, quando, porque: 'cancelada' | 'nao_achei' | 'sem_pedido' }] } */
/* os tipos da carteira que são devolução (30/12: com nome, porque lib/checkout/devolvidos-tiktok-shopee lê os mesmos) */
const TIPO_DEVOLUCAO = /RETURN|REFUND|_RR|ADJUSTMENT_FOR_RR/;
function custoDasDevolucoes(devolucoes, transacoes) {
  const txt = v => String(v == null ? '' : v).trim(), cancelada = d => String(d.status || '').toUpperCase() === 'CANCELLED';
  const lista = Object.values(devolucoes || {}).filter(d => d && txt(d.return_sn)), porSn = new Map(lista.map(d => [txt(d.return_sn), d]));
  const doPedido = new Map(), centavos = new Map(), soltos = new Map(), semDevolucao = [];
  for (const d of lista) { const p = txt(d.order_sn); if (p) doPedido.set(p, (doPedido.get(p) || []).concat(d)); }
  const levar = (sn, c) => centavos.set(sn, (centavos.get(sn) || 0) + c);
  for (const x of Object.values(transacoes || {})) {
    if (!x || !TIPO_DEVOLUCAO.test(String(x.tipo || '').toUpperCase())) continue;
    const c = -Math.round(_num(x.valor) * 100); if (c <= 0) continue;
    const p = txt(x.order_sn), sn = txt(x.refund_sn), d = porSn.get(sn);
    const fora = porque => semDevolucao.push({ order_sn: p || null, refund_sn: sn || null, valor: c / 100, quando: Number(x.quando) || 0, porque });
    if (sn) { if (d && !cancelada(d)) levar(sn, c); else fora(d ? 'cancelada' : 'nao_achei'); }
    else if (!p) fora('sem_pedido');
    else if (!(doPedido.get(p) || []).some(y => !cancelada(y))) fora(doPedido.has(p) ? 'cancelada' : 'nao_achei');
    else soltos.set(p, (soltos.get(p) || 0) + c);
  }
  for (const [p, total] of soltos) {
    const validas = doPedido.get(p).filter(d => !cancelada(d)), semDebito = validas.filter(d => !centavos.has(txt(d.return_sn)));
    const alvos = (semDebito.length ? semDebito : validas).map(d => txt(d.return_sn)).sort();
    dividir(total / 100, alvos.map(() => 1)).forEach((v, i) => levar(alvos[i], Math.round(v * 100)));
  }
  return { porDevolucao: new Map(Array.from(centavos, ([sn, c]) => [sn, c / 100])), semDevolucao };
}

module.exports = { coletarDevolucoes, coletarCarteira, custoDasDevolucoes, TIPO_DEVOLUCAO };
