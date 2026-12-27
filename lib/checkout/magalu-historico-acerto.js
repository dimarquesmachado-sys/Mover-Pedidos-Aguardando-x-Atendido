'use strict';
/* lib/checkout/magalu-historico-acerto.js — O ACERTO DO QUE JÁ ESTÁ GRAVADO DO MAGALU (25/12/2026; item 5 de docs/MAGALU-COBRANCAS.md).

   O dono: "O ano todo, mesmo te dando acesso, API, e o dashboard tudo errado … Faça o conserto absoluto, total". As linhas do ano foram gravadas com
   a taxa e o frete do Bling. Isto corrige NO LUGAR, sem refazer o mês pelo Bling: pra cada pedido que está no cofre (lib/magalu-financeiro-cofre),
   põe nas linhas dele a comissão e o frete que o Magalu cobrou, divididos pelo valor de cada linha, e refaz a margem. Nada mais da linha muda.

   E tira o PEDIDO CONTADO DUAS VEZES: a caça gravou a venda da noite com o dia em UTC (`MG-<código>`) e o Bling, no dia de Brasília, um dia antes —
   o backfill de um dia não via a cópia do outro. Quando o mesmo número do Magalu tem a linha do Bling E a da caça, sai a da caça. (O #1618
   fechou a porta da caça; a do refazer do período, em qualquer canal, é lib/checkout/vigia-vendas. Isto limpa o que ficou.)

   NÃO mexe em: pedido fora do cofre, cancelado (quem tira é a varredura dos cancelados) e pedido com devolução (o Magalu já estornou parte).
   O Bling às vezes grava o outro número do pedido (o UUID do Magalu): a linha é casada pelo código que o Magalu diz (`codigosDe`); a que não der
   pra traduzir fica como está e aparece em `sem_o_codigo`.
   A margem nula com o imposto desconhecido (zero) continua nula: os leitores do histórico só a refazem quando souberem a alíquota.
   O que muda é guardado ANTES, linha a linha, em `_magalu-acerto-antes.jsonl` (a pasta tem backup diário); sem conseguir guardar, não muda nada.
   Rodar de novo não faz nada: a linha já certa não é regravada.

   acertar({ de, ate, gravar }) → o resumo (com o antes e o depois) — `gravar: false` só mostra. */
const path = require('path');
const { temCodigo } = require('./magalu-cobrado'), { simbolico, pecaAcertada } = require('./vigia-vendas');
const cent = (v) => Math.round(v * 100) / 100, num = (v) => (v == null || v === '' || !isFinite(Number(v)) ? null : Number(v));
const DIA = /^\d{4}-\d{2}-\d{2}$/, ehDaCaca = (l) => /^MG-/.test(String(l.numero_pedido || ''));
const CAMPOS = 'id,numero_pedido,numero_loja,data_venda,sku,descricao,quantidade,valor_produto,valor_nota,custo,comissao,frete_vendedor,imposto,margem,uf,comissao_fonte,frete_fonte';
const maisDias = (dia, n) => new Date(Date.parse(dia + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);

/* divide um valor do pedido pelas linhas, pelo valor de cada uma, sem perder centavo (a sobra fica na última) */
function repartir(total, linhas) {
  const soma = linhas.reduce((s, l) => s + (num(l.valor_produto) || 0), 0); let resta = Math.round(total * 100);
  return linhas.map((l, i) => { const c = i === linhas.length - 1 ? resta : Math.round(total * 100 * (soma > 0 ? (num(l.valor_produto) || 0) / soma : 1 / linhas.length)); resta -= c; return c / 100; });
}

/* o que muda, sem gravar. linhas: as do período com 3 dias de folga (o par repetido pode estar do outro lado da borda) */
function planejar(linhas, o) {
  const dentro = (l) => { const d = String(l.data_venda || '').slice(0, 10); return d >= o.de && d <= o.ate; };
  const pedidos = new Map(), plano = { mudar: [], apagar: [], cont: { pedidos: 0, liquidado: 0, previa: 0, cancelado: 0, devolucao: 0, fora_do_cofre: 0, ja_certos: 0, acertados: 0, repetidos: 0, sem_o_codigo: 0 } }, codigos = o.codigos || {};
  for (const l of linhas) { const nl = String(l.numero_loja || '').trim(), k = temCodigo(nl) ? nl.replace(/^LU-/i, '') : codigos[nl]; if (!k) { if (nl && dentro(l)) plano.cont.sem_o_codigo++; continue; } if (!pedidos.has(k)) pedidos.set(k, []); pedidos.get(k).push(l); }
  for (const [numero, todas] of pedidos) {
    const vale = (x) => x.reduce((s, l) => s + (num(l.valor_produto) || 0), 0), daCaca = todas.filter(ehDaCaca), bling = todas.filter((l) => !ehDaCaca(l));
    /* 27/12: a peça em garantia (pedido simbólico com o número da venda) não divide a tarifa com a venda original — vigia-vendas */
    const dela = (l) => bling.filter((x) => x.numero_pedido === l.numero_pedido), doBling = simbolico(vale(bling)) ? bling : bling.filter((l) => !simbolico(vale(dela(l))));
    /* a nota refeita a centavos no Bling não é a venda: a linha da caça é a única com o valor certo e fica (Codex #1886) */
    const mesma = doBling.length > 0 && vale(doBling) >= vale(daCaca) * 0.5, ls = mesma || !daCaca.length ? doBling : daCaca;
    if (mesma && daCaca.some(dentro)) { plano.apagar.push(...daCaca.filter(dentro)); plano.cont.repetidos++; }
    if (!ls.some(dentro)) continue;
    if (pecaAcertada(ls)) continue;
    plano.cont.pedidos++;
    const c = o.cobrado.doPedido(numero, { dia: String(ls[0].data_venda || '').slice(0, 10), itens: ls.map((l) => ({ sku: l.sku, qtd: num(l.quantidade), valor: num(l.valor_produto) })) });
    plano.cont[c.situacao]++;
    if (c.situacao !== 'liquidado' && c.situacao !== 'previa') continue;
    const com = c.comissao_fonte === 'real' ? repartir(c.comissao, ls) : null;
    /* o frete previsto só entra no que ainda não liquidou: nele, o "real" gravado não veio do Magalu */
    const fre = c.frete != null ? repartir(c.frete, ls) : null; let mudou = false;
    ls.forEach((l, i) => {
      const d = { comissao: com ? com[i] : num(l.comissao), comissao_fonte: com ? 'real' : l.comissao_fonte, frete_vendedor: fre ? fre[i] : num(l.frete_vendedor), frete_fonte: fre ? c.frete_fonte : l.frete_fonte === 'real' ? 'estimado' : l.frete_fonte };
      if (!Object.keys(d).some((k) => (/_fonte$/.test(k) ? d[k] !== l[k] : d[k] !== num(l[k])))) return;   /* já certa */
      const custo = num(l.custo);
      const imp = num(l.imposto) || 0;
      d.margem = custo != null && (imp > 0 || l.margem != null) && d.comissao != null && d.frete_vendedor != null ? cent((num(l.valor_produto) || 0) - custo - d.comissao - d.frete_vendedor - imp) : null;
      plano.mudar.push({ antes: l, depois: d }); mudou = true;
    });
    plano.cont[mudou ? 'acertados' : 'ja_certos']++;
  }
  return plano;
}

function somar(plano) {
  const z = () => ({ comissao: 0, frete: 0, margem: 0 }), r = { antes: z(), depois: z(), por_mes: {}, repetidos: { linhas: plano.apagar.length, venda: 0, margem: 0 } };
  for (const { antes: a, depois: d } of plano.mudar) { const m = String(a.data_venda || '').slice(0, 7), pm = r.por_mes[m] = r.por_mes[m] || { linhas: 0, antes: z(), depois: z() }; pm.linhas++;
    for (const [para, l] of [['antes', a], ['depois', d]]) for (const alvo of [r[para], pm[para]]) { alvo.comissao = cent(alvo.comissao + (num(l.comissao) || 0)); alvo.frete = cent(alvo.frete + (num(l.frete_vendedor) || 0)); alvo.margem = cent(alvo.margem + (num(l.margem) || 0)); } }
  for (const l of plano.apagar) { r.repetidos.venda = cent(r.repetidos.venda + (num(l.valor_produto) || 0)); r.repetidos.margem = cent(r.repetidos.margem + (num(l.margem) || 0)); }
  return r;
}

/** o: { empresa, supaReq, CACHE_DIR, readJson, lerBanco?, cofre?, guardarAntes?(texto), pausa?, codigosDe?(de, ate) → Promise { uuid: código } } */
function criar(o) {
  const guardar = o.guardarAntes || ((t) => require('fs').appendFileSync(path.join(o.CACHE_DIR, '_magalu-acerto-antes.jsonl'), t));
  const dorme = (ms) => new Promise((r) => setTimeout(r, o.pausa == null ? ms : o.pausa));
  const base = 'vendas_historico?empresa=eq.' + encodeURIComponent(o.empresa) + '&canal=eq.magalu';

  async function ler(de, ate) {
    const out = [];
    for (let pg = 0; ; pg++) {
      if (pg >= 100) throw new Error('mais de 100 mil linhas do Magalu no período: peça um período menor');
      const r = await o.supaReq(o.empresa, 'GET', base + '&data_venda=gte.' + maisDias(de, -3) + '&data_venda=lte.' + maisDias(ate, 3) + '&select=' + CAMPOS + '&order=id.asc&limit=1000&offset=' + pg * 1000, null);
      let l = null; try { l = r && r.ok ? JSON.parse(r.body || 'null') : null; } catch (e) { l = null; }
      if (!Array.isArray(l)) throw new Error('não li o histórico (' + ((r && r.status) || 'sem resposta') + ')');
      out.push(...l); if (l.length < 1000) return out;
    }
  }

  async function acertar(p) {
    const { de, ate, gravar } = p || {};
    if (!DIA.test(String(de || '')) || !DIA.test(String(ate || '')) || de > ate) throw new Error('período inválido');
    const cobrado = require('./magalu-cobrado').criar({ empresa: o.empresa, CACHE_DIR: o.CACHE_DIR, readJson: o.readJson, lerBanco: o.lerBanco, cofre: o.cofre });
    const linhas = await ler(de, ate); let codigos = {}, aviso = null;
    if (o.codigosDe && linhas.some((l) => l.numero_loja && !temCodigo(String(l.numero_loja).trim()))) { try { codigos = (await o.codigosDe(maisDias(de, -3), maisDias(ate, 3))) || {}; } catch (e) { aviso = 'não traduzi os números de pedido em outro formato: ' + String((e && e.message) || e).slice(0, 120); } }
    const plano = planejar(linhas, { de, ate, cobrado, codigos });
    const res = Object.assign({ de, ate, gravou: gravar === true, linhas_a_mudar: plano.mudar.length, linhas_repetidas: plano.apagar.length }, plano.cont, somar(plano), aviso ? { aviso } : {});
    if (gravar !== true || (!plano.mudar.length && !plano.apagar.length)) return res;
    const em = new Date().toISOString();
    guardar(plano.mudar.map((m) => JSON.stringify({ em, empresa: o.empresa, acao: 'mudar', antes: m.antes, depois: m.depois })).concat(plano.apagar.map((l) => JSON.stringify({ em, empresa: o.empresa, acao: 'apagar', antes: l }))).join('\n') + '\n');
    Object.assign(res, { mudadas: 0, apagadas: 0, sumiram: 0, falhas: 0 });
    for (const m of plano.mudar) {
      const r = await o.supaReq(o.empresa, 'PATCH', base + '&id=eq.' + encodeURIComponent(m.antes.id), m.depois);
      let l = null; try { l = r && r.ok ? JSON.parse(r.body || 'null') : null; } catch (e) { l = null; }
      if (!Array.isArray(l)) res.falhas++; else if (!l.length) res.sumiram++; else res.mudadas++;   /* sumiu: o período foi refeito no meio, e a linha nova já nasceu certa */
      await dorme(60);
    }
    for (const l of plano.apagar) {
      const r = await o.supaReq(o.empresa, 'DELETE', base + '&id=eq.' + encodeURIComponent(l.id) + '&numero_pedido=like.MG-*', null);
      if (r && r.ok) res.apagadas++; else res.falhas++;
      await dorme(60);
    }
    return res;
  }
  return { acertar };
}

module.exports = { criar, planejar, repartir };
