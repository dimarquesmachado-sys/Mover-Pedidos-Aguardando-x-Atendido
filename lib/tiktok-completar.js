'use strict';
// ════════════════════════════════════════════════════════════════════════════════
//  COMPLETAR A TARIFA DO TIKTOK NO HISTÓRICO — sem backfill (18/08/2026)
// ════════════════════════════════════════════════════════════════════════════════
//  O buraco que isto fecha: a liquidação do TikTok demora dias, então a venda RECENTE
//  entra no histórico com a tarifa do BLING (subestimada: medido 11,6% contra 27,5% reais).
//  Até hoje, a única forma de corrigir era rodar o backfill do período de novo — que apaga
//  e regrava tudo, leva horas e já custou dado perdido duas vezes.
//
//  Aqui é o oposto: NÃO apaga nada. Lê as linhas do TikTok que ainda estão com a tarifa
//  antiga, calcula a nova e faz UPDATE só de `comissao`, `frete_vendedor` e `margem`.
//  Roda em minutos e pode rodar todo dia.
//
//  ⚠️ RATEIO: a tarifa é do PEDIDO e o histórico é por ITEM. O backfill rateia pelo valor
//  da linha; aqui é idêntico, senão pedido com 2 itens ficaria com tarifa dobrada.
//
//  28/12/2026 (auditoria do Codex, fichas A098, A099 e A100):
//   · sem o imposto da linha (ou sem o custo) a margem fica NULA: quem lê o histórico a refaz quando souber a alíquota;
//     antes entrava como imposto zero, e o lucro saía maior;
//   · só conta o que o banco confirmou, linha a linha: pedido corrigido é o que ficou inteiro; o que gravou uma linha e não a outra
//     é `pedidos_pela_metade` (e volta na próxima, sem somar de novo a tarifa já reconhecida); a simulação responde "a corrigir";
//   · a leitura é página a página pelo id (dois itens do mesmo pedido empatavam na ordem, e um podia sair duas vezes e o outro nenhuma);
//     e o pedido cujas linhas mudaram entre a leitura e a gravação (um período refeito ao mesmo tempo) não é mexido.
//
//  01/01/2027 — A VENDA QUE O EXTRATO AINDA NÃO TROUXE. O TikTok leva uns 10 dias pra liquidar, e até lá ninguém diz o frete da loja: a parcela ia nula ("ausente") e a venda ficava FORA do
//  lucro no Mês e no Ano. Com a Girassol vendendo, são sempre os últimos 10 dias de TikTok a menos. O frete dela é previsto em ZERO, marcado "estimado": medido na AMBTotal (jul a dez/2026), a
//  loja não pagou frete em 145 de 153 vendas liquidadas. A tarifa já tinha a regra provisória, na leitura (historico.js › _tkTarifaPedido). O extrato chega e troca as duas pelas de verdade.
//  Só até 45 dias da venda: depois disso a falta do extrato é outra coisa (lib/tiktok-sem-pagamento), e a venda volta a ficar fora (Codex #2765). Também volta a que o extrato trouxe sem tarifa.
//
//  ctx = { empresa, supaReq(empresa, metodo, pathQuery, body), lerFinanceiro() -> {order_sn: reg} }
const { pecaAcertada } = require('./checkout/vigia-vendas');
const _n = v => { const x = Number(v); return isFinite(x) ? Math.round(x * 100) / 100 : 0; };
const _tem = v => v !== null && v !== undefined && v !== '' && isFinite(Number(v));
/* o imposto da linha é sabido? Nulo não é, e zero também não: só a linha de centavos tem imposto que arredonda pra zero */
const _temImposto = l => _tem(l.imposto) && (Number(l.imposto) > 0 || Math.max(_n(l.valor_nota), _n(l.valor_produto)) <= 0.5);
/* sem o custo, o valor ou o imposto, não há margem */
const _margem = (l, com, fre) => (_tem(l.custo) && _tem(l.valor_produto) && _temImposto(l) ? _n(Number(l.valor_produto) - Number(l.custo) - com - fre - Number(l.imposto)) : null);
const _igual = (a, b) => (_tem(a) && _tem(b) ? Math.abs(Number(a) - Number(b)) < 0.005 : !_tem(a) && !_tem(b));
const _lista = r => { try { const a = JSON.parse(r.body || '[]'); return Array.isArray(a) ? a : null; } catch (e) { return null; } };

const DIAS_ESPERA = 45;
/* a venda deste dia ainda pode estar só esperando o extrato? */
const esperaExtrato = (dia, agora) => /^\d{4}-\d{2}-\d{2}/.test(String(dia || '')) && String(dia).slice(0, 10) >= new Date((agora || Date.now()) - DIAS_ESPERA * 86400000).toISOString().slice(0, 10);

/* as linhas do pedido que não tem tarifa no extrato: esperando por ele, entram no lucro com o frete previsto; não é mais espera, as previstas saem → { entraram, sairam, ruins } (linhas) */
async function comFretePrevisto(ctx, itens, noExtrato, seco) {
  let entraram = 0, sairam = 0, ruins = 0;
  for (const l of itens) {
    const espera = !noExtrato && esperaExtrato(l.data_venda);
    if (espera ? (l.frete_fonte !== 'ausente' || _tem(l.frete_vendedor)) : l.frete_fonte !== 'estimado') continue;
    if (!seco) {
      const up = await ctx.supaReq(ctx.empresa, 'PATCH', 'vendas_historico?id=eq.' + encodeURIComponent(String(l.id)) + '&frete_fonte=eq.' + l.frete_fonte + '&select=id',
        !espera ? { frete_vendedor: null, frete_fonte: 'ausente', margem: null } : { frete_vendedor: 0, frete_fonte: 'estimado', margem: _tem(l.comissao) && l.comissao_fonte !== 'ausente' ? _margem(l, Number(l.comissao), 0) : null });
      const volta = up && up.ok ? _lista(up) : null;
      if (!volta) { ruins++; continue; }
      if (!volta.length) continue;   /* a linha mudou desde a leitura: fica pra próxima */
    }
    if (espera) entraram++; else sairam++;
  }
  return { entraram, sairam, ruins };
}

async function completarTarifas(ctx, dias, opts) {
  const nDias = Math.min(400, Math.max(1, Number(dias) || 45));
  const desde = new Date(Date.now() - nDias * 86400000).toISOString().slice(0, 10);
  const seco = !!(opts && opts.simular);
  const pedidos = ctx.lerFinanceiro() || {};
  if (!Object.keys(pedidos).length) {
    return { ok: false, erro: 'o arquivo do financeiro do TikTok está vazio — rode /tiktok/financeiro-coletar antes' };
  }

  // 1) puxa as linhas de TikTok do período
  // Codex (P1): o PATCH precisa mirar UMA linha. `numero_pedido`, `numero_loja` e `data_venda`
  // são IGUAIS em todos os itens do pedido — filtrar por eles atualizaria o pedido inteiro a
  // cada volta e a última alocação sobrescreveria as anteriores, multiplicando a tarifa. Por
  // isso o `id` entra no select e vira a chave do UPDATE.
  const campos = 'id,numero_pedido,numero_loja,data_venda,valor_nota,valor_produto,custo,comissao,frete_vendedor,imposto,margem,comissao_fonte,frete_fonte';
  const linhas = [];
  const TETO = 60000;
  const doPeriodo = 'vendas_historico?empresa=eq.' + encodeURIComponent(ctx.empresa) + '&canal=eq.tiktok&data_venda=gte.' + desde;
  let truncou = true, depoisDe = null;
  while (linhas.length < TETO) {
    const r = await ctx.supaReq(ctx.empresa, 'GET', doPeriodo + (depoisDe === null ? '' : '&id=gt.' + encodeURIComponent(String(depoisDe))) +
      '&select=' + campos + '&order=id.asc&limit=1000', null);
    if (!r || !r.ok) return { ok: false, erro: 'não consegui ler o histórico: ' + ((r && r.erro) || ('HTTP ' + (r && r.status))) };
    // Codex (P2): corpo ilegível virava "página vazia" e a rotina terminava com ok:true
    // tendo corrigido nada. Agora falha explicitamente.
    const arr = _lista(r);
    if (!arr) return { ok: false, erro: 'a resposta do histórico não veio como lista (depois de ' + linhas.length + ' linhas)' };
    if (arr.some(l => !l || l.id === null || l.id === undefined || l.id === '')) return { ok: false, erro: 'o histórico respondeu linha sem o id' };
    linhas.push.apply(linhas, arr);
    if (arr.length < 1000) { truncou = false; break; }
    depoisDe = arr[arr.length - 1].id;
  }
  // Codex (P2): teto atingido com página cheia = lista cortada. Dizer isso é melhor que corrigir um pedaço arbitrário e reportar sucesso.
  if (truncou) return { ok: false, erro: 'mais de ' + TETO + ' linhas de TikTok no período — reduza &dias= e rode em partes' };

  // 2) agrupa por pedido (a tarifa é do pedido; o histórico é por item)
  const porPedido = {};
  for (const l of linhas) {
    const sn = String(l.numero_loja || '').trim();
    if (!sn) continue;
    (porPedido[sn] = porPedido[sn] || []).push(l);
  }

  let previstos = 0, vencidos = 0, semDado = 0, jaOk = 0, atualizados = 0, metade = 0, mudaram = 0, linhasTocadas = 0, falhas = 0;
  let deltaTarifa = 0;
  const exemplos = [];

  for (const sn of Object.keys(porPedido)) {
    const reg = pedidos[sn];
    if (!reg || !(Number(reg.tarifa) > 0)) {
      semDado++;
      const p = await comFretePrevisto(ctx, porPedido[sn], !!reg, seco);
      falhas += p.ruins; linhasTocadas += p.entraram + p.sairam; if (p.entraram) previstos++; if (p.sairam) vencidos++;
      continue;
    }
    /* 27/12: a peça em garantia já acertada tem o número da venda, e a tarifa do extrato é só da venda (vigia-vendas); o número do pedido no Bling separa as duas */
    const itens = porPedido[sn].filter((l) => !pecaAcertada(porPedido[sn].filter((x) => x.numero_pedido === l.numero_pedido)));
    if (!itens.length) { jaOk++; continue; }
    const tarifaNova = _n(reg.tarifa);
    const tarifaAtual = _n(itens.reduce((s, l) => s + (Number(l.comissao) || 0), 0));
    // frete: líquido negativo = custo da loja; positivo = sobrou (entra como crédito)
    const freteNovo = _n(-(Number(reg.frete_liquido) || 0));
    const freteAtual = _n(itens.reduce((s, l) => s + (Number(l.frete_vendedor) || 0), 0));
    /* Codex #913 (P2): o valor pode já bater e a FONTE gravada ainda dizer 'ausente'/'estimado' (linha de antes da fonte
       existir, ou escrita com o financeiro faltando) — aí o reparo segue e grava a fonte 'real' junto, senão o painel
       continuaria chamando de inflada uma margem que já é fechada. */
    const fontesReais = itens.every(l => l.comissao_fonte === 'real' && l.frete_fonte === 'real');
    const margemSemImposto = itens.some(l => _tem(l.margem) && !_temImposto(l));   /* gravada como se o imposto fosse zero (A098) */
    if (fontesReais && !margemSemImposto && Math.abs(tarifaNova - tarifaAtual) < 0.01 && Math.abs(freteNovo - freteAtual) < 0.01) { jaOk++; continue; }

    /* as linhas do pedido ainda são as que eu li? (um período refeito ao mesmo tempo troca todas) */
    if (!seco) {
      const agora = await ctx.supaReq(ctx.empresa, 'GET', doPeriodo + '&numero_loja=in.(' + Array.from(new Set(porPedido[sn].map(l => String(l.numero_loja)))).map(x => encodeURIComponent('"' + x + '"')).join() + ')' + '&select=id&order=id.asc&limit=1000', null);
      const la = agora && agora.ok ? _lista(agora) : null;
      if (!la) { falhas += itens.length; continue; }
      const ids = l => l.map(x => String(x.id)).sort().join();
      if (ids(la) !== ids(porPedido[sn])) { mudaram++; continue; }
    }

    // Codex (P2): o backfill rateia pela fração do VALOR DO PRODUTO e calcula a margem a
    // partir dele (`it.vt`), não do valor da nota. Usar valor_nota aqui deixaria o histórico
    // corrigido diferente de um backfill novo sempre que houver desconto ou frete embutido.
    const totalProd = itens.reduce((s, l) => s + (Number(l.valor_produto) || 0), 0);
    let sobraT = tarifaNova, sobraF = freteNovo, mexidas = 0, ruins = 0, reconhecida = 0;
    for (let i = 0; i < itens.length; i++) {
      const l = itens[i];
      const ultimo = (i === itens.length - 1);
      const frac = totalProd > 0 ? ((Number(l.valor_produto) || 0) / totalProd) : (1 / itens.length);
      // o ÚLTIMO item leva a sobra do arredondamento — senão a soma das partes não bate com o total
      const comItem = ultimo ? _n(sobraT) : _n(tarifaNova * frac);
      const freItem = ultimo ? _n(sobraF) : _n(freteNovo * frac);
      sobraT = _n(sobraT - comItem); sobraF = _n(sobraF - freItem);
      // Codex (P2): sem custo conhecido, o backfill deixa a margem NULA de propósito. Trocar
      // null por 0 transformaria lucro desconhecido em lucro declarado.
      const campos2 = { comissao: comItem, frete_vendedor: freItem, comissao_fonte: 'real', frete_fonte: 'real' };   /* tarifa e frete vieram do extrato do TikTok */
      campos2.margem = _margem(l, comItem, freItem);
      /* a linha que já está assim (a metade boa de uma rodada que falhou) não é regravada nem contada de novo */
      if (l.comissao_fonte === 'real' && l.frete_fonte === 'real' && _igual(l.comissao, comItem) && _igual(l.frete_vendedor, freItem) && _igual(l.margem, campos2.margem)) continue;
      const aMais = comItem - (Number(l.comissao) || 0);
      if (seco) { mexidas++; reconhecida += aMais; continue; }
      const up = await ctx.supaReq(ctx.empresa, 'PATCH',
        'vendas_historico?id=eq.' + encodeURIComponent(String(l.id)) + '&select=id', campos2);
      // Codex (P2): `ok` só diz que o PostgREST aceitou — PATCH que casa ZERO linhas também
      // volta ok. Com `select=id` e Prefer representation, dá pra exigir a linha de volta.
      const volta = up && up.ok ? _lista(up) : null;
      if (volta && volta.length) { mexidas++; reconhecida += aMais; } else ruins++;
    }
    linhasTocadas += mexidas; falhas += ruins; deltaTarifa = _n(deltaTarifa + reconhecida);
    if (ruins) { if (mexidas) metade++; continue; }
    if (!mexidas) { jaOk++; continue; }
    atualizados++;
    if (exemplos.length < 10) exemplos.push({ pedido: sn, tarifa_antes: tarifaAtual, tarifa_agora: tarifaNova, itens: itens.length });
  }

  return {
    ok: true, empresa: ctx.empresa, dias: nDias, simulacao: seco,
    pedidos_no_historico: Object.keys(porPedido).length,
    ja_estavam_certos: jaOk, sem_financeiro_ainda: semDado,
    /* na simulação nada foi gravado: os números vêm como "a corrigir", e os de gravado ficam em zero */
    pedidos_corrigidos: seco ? 0 : atualizados, linhas_atualizadas: seco ? 0 : linhasTocadas, tarifa_a_mais_reconhecida: seco ? 0 : deltaTarifa,
    ...(seco ? { pedidos_a_corrigir: atualizados, linhas_a_atualizar: linhasTocadas, tarifa_a_reconhecer: deltaTarifa } : {}),
    com_o_frete_previsto: previstos,   /* dos sem financeiro: os que entraram no lucro como estimados (na simulação, os que entrariam) */
    sairam_da_espera: vencidos,   /* os previstos que passaram de 45 dias sem extrato, ou que o extrato trouxe sem tarifa: fora do lucro de novo */
    pedidos_pela_metade: metade, falhas, mudaram_no_meio: mudaram, exemplos,
    nota: 'sem_financeiro_ainda = venda recente que o TikTok ainda não liquidou; ela se corrige sozinha quando o extrato sair. Nada é apagado aqui: só UPDATE de comissao, frete_vendedor e margem.'
  };
}

/* 24/10: o "completador" DA EMPRESA — o embrulho que era cópia na Girassol e na AMB (iguais a menos da chave da
   empresa) e que a GOOD não tinha. Lê o financeiro do TikTok DA empresa (_tiktok_financeiro_<empresa>.json, o mesmo
   arquivo que o coletor grava) e corrige a tarifa das vendas que já liquidaram no histórico dela. `aoAtualizar` é
   chamado quando alguma linha mudou de verdade (a empresa limpa o cache do histórico do painel).
   o: { supaReq(empresa, metodo, caminho, corpo), aoAtualizar?, fs?, path? } */
function criarCompletadorDaEmpresa(empresa, o) {
  const emp = String(empresa || '').trim().toLowerCase();
  if (!emp) throw new Error('tiktok-completar: empresa obrigatória');
  const fs2 = (o && o.fs) || require('fs'), path2 = (o && o.path) || require('path');
  return async function completarTarifaTikTok(dias, opts) {
    const arq = path2.join(process.env.TIKTOK_CACHE_DIR || '/data', '_tiktok_financeiro_' + emp + '.json');
    const lerFinanceiro = () => { try { return (JSON.parse(fs2.readFileSync(arq, 'utf8')) || {}).pedidos || {}; } catch (e) { return {}; } };
    const r = await completarTarifas({ empresa: emp, supaReq: o.supaReq, lerFinanceiro }, dias, opts || {});
    if (r && r.ok && !r.simulacao && r.linhas_atualizadas && o && typeof o.aoAtualizar === 'function') {
      try { o.aoAtualizar(); } catch (e) { /* cache é conveniência: não derruba a correção */ }
    }
    return r;
  };
}

module.exports = { esperaExtrato, completarTarifas, criarCompletadorDaEmpresa };
