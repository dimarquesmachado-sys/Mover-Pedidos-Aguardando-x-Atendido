'use strict';

/**
 * lib/ml-billing-mapa.js — o mapa de tarifas por pedido, SEM carregar o billing inteiro (04/09).
 *
 * O QUE QUEBROU: o _ml_billing.json chegou a 96.293 tarifas — 15 MB em disco e ~28 MB de heap
 * a cada JSON.parse. O gbo-app fazia esse parse em SETE pontos (mapa do backfill, cards do
 * dashboard, canário, rotas de consulta). Bastavam alguns coincidirem pra estourar os 512 MB
 * do plano e o Node abortar com status 134 — foi o que derrubou o serviço três vezes em 03/09
 * e duas em 04/09, sempre com o backfill em curso, às vezes com só 14 pedidos varridos.
 *
 * O arquivo cresceu por causa das PRÓPRIAS melhorias da véspera: classificar tudo, guardar 90
 * caracteres de descrição e o campo `cartao` engordaram cada registro, e o re-sync completo
 * trouxe 12 períodos de uma vez.
 *
 * COMO RESOLVE: o mapa que interessa é minúsculo — soma de comissão e frete por número de
 * pedido. Em vez de carregar tudo pra montá-lo toda vez, esta lib:
 *   1. lê o billing UMA vez em STREAM (nunca o arquivo inteiro na memória);
 *   2. grava o resultado num índice pequeno em disco (_ml_billing_mapa.json);
 *   3. nas próximas chamadas devolve o índice, se ele for mais novo que o billing.
 * Assim o backfill não paga o custo de 28 MB a cada mês, e nenhuma rota paga duas vezes.
 */

const fs = require('fs');
const path = require('path');
const readline = require('readline');

const CATS_PEDIDO = new Set(['comissao', 'mp', 'parcelamento', 'antecipacao']);

/* 23/12/2026 — A TAXA DE PARCELAMENTO QUE O COMPRADOR PAGA NÃO É CUSTO DA VENDA. O dono mandou as telas de três vendas da AMBTotal
   que o dashboard mostrava com custo a mais. Na 2000020238595692 (R$ 137,90, Clássico): "Acréscimo no preço (pago pelo comprador)
   R$ 22,48 · Taxa de parcelamento − R$ 22,48 · Tarifa de venda − R$ 15,86". O ML cobra a taxa e recebe o MESMO valor do comprador
   — pra loja dá zero — e a fatura traz só a cobrança: "Taxa de parcelamento (equivalente ao acréscimo no preço pago pelo
   comprador)". Somada na comissão, a venda aparecia com R$ 38,34 de tarifa em vez de R$ 15,86 (AMB, 01–21/12: R$ 1.265,89 em 65
   vendas). A outra "Taxa de parcelamento" (sem o parêntese) continua custo da venda. O estorno dela já é 'credito' (fora da soma).
   UMA regra só, pros dois leitores (este mapa e as vendas diretas do backfill-motor). */
const PARCELAMENTO_DO_COMPRADOR = /parcelamento \(equivalente ao acr.scimo/i;
/** A linha da fatura entra na COMISSÃO do pedido? (categoria gravada + o texto dela) */
function entraNaComissao(categoria, texto) {
  if (!CATS_PEDIDO.has(categoria)) return false;
  return !(categoria === 'parcelamento' && PARCELAMENTO_DO_COMPRADOR.test(String(texto || '')));
}
/* a regra de quem monta o índice — mudou a regra, o número sobe e o índice velho em disco é refeito */
const VERSAO_DO_MAPA = 3;

/* 23/12/2026 — O FRETE QUE O COMPRADOR PAGOU NÃO É CUSTO DA LOJA. A linha de envio da fatura traz o envio INTEIRO (a parte da loja
   + a do comprador), e o que o comprador pagou volta pra loja no pagamento. Visto em duas vendas da AMBTotal (`/ml-flex-debug`):
     2000020151911760 (Full):   fatura 72,74 = 20,75 da loja (`senders[0].cost`, o "por sua conta" da tela) + 51,99 do comprador
     2000020250873430 (coleta): fatura 79,74 = 50,75 da loja + 28,99 do comprador
   O histórico gravava os 72,74 como frete da loja (AMB, 01–21/12: ~63 vendas, quase R$ 1.000 de custo a mais). A fatura diz quanto
   foi do comprador em `shipping_info.receiver_shipping_cost` (documentação do ML, "Relatórios de faturamento"); a coleta guarda em
   `rc`, com o envio em `s` (lib/checkout/ml-billing). Aqui o frete do pedido = as linhas de envio − o do comprador, UMA vez por
   envio (duas linhas do mesmo envio não descontam em dobro), nunca abaixo de zero. Linha gravada antes disto não tem `rc`: fica
   como estava até a fatura do período ser relida. UM somador só, pros dois leitores (o mapa e as vendas diretas do motor). */
function novoSomador(opcoes) {
  const comPack = !(opcoes && opcoes.comPack === false);
  const com = {}, fre = {}, doComprador = {};
  const poe = (alvo, chave, v) => { if (!chave) return; const k = String(chave); alvo[k] = Math.round(((alvo[k] || 0) + v) * 100) / 100; };
  return {
    /** t: a linha gravada da fatura { v, c, o, p, t, rc, s } */
    soma(t) {
      if (!t) return;
      const v = Number(t.v) || 0;
      const chaves = [t.o || null];
      if (comPack && t.p && t.p !== t.o) chaves.push(t.p);
      if (entraNaComissao(t.c, t.t)) { for (const k of chaves) poe(com, k, v); return; }
      if (t.c !== 'frete') return;
      for (const k of chaves) poe(fre, k, v);
      const rc = Number(t.rc);
      if (isFinite(rc) && rc > 0) for (const k of chaves) { if (!k) continue; const kk = String(k); (doComprador[kk] = doComprador[kk] || {})[String(t.s || '_')] = rc; }
    },
    fecha() {
      for (const k of Object.keys(doComprador)) {
        if (fre[k] == null) continue;
        const r = Object.values(doComprador[k]).reduce((a, b) => a + b, 0);
        fre[k] = Math.max(0, Math.round((fre[k] - r) * 100) / 100);
      }
      return { com, fre };
    },
  };
}

function arqMapa(cacheDir) { return path.join(cacheDir, '_ml_billing_mapa.json'); }
function arqBilling(cacheDir) { return path.join(cacheDir, '_ml_billing.json'); }

/** O índice em disco ainda vale? (existe e é mais novo que o billing) */
function indiceValido(cacheDir) {
  try {
    const a = fs.statSync(arqMapa(cacheDir)), b = fs.statSync(arqBilling(cacheDir));
    return a.mtimeMs >= b.mtimeMs;
  } catch (e) { return false; }
}

/**
 * Monta o mapa lendo o billing em stream. O JSON é um objeto único, então não dá pra ler
 * linha a linha como JSONL — mas o arquivo é gravado com indentação de 2 espaços, o que põe
 * uma tarifa por bloco. Lemos por pedaços e extraímos os campos que importam com um
 * varredor de chaves, sem materializar o objeto todo.
 */
async function montar(cacheDir) {
  const somador = novoSomador();
  const arq = arqBilling(cacheDir);
  if (!fs.existsSync(arq)) return { com: {}, fre: {}, tarifas: 0, vazio: true };

  /* uma tarifa por linha no arquivo indentado: {"d":"...","v":1.23,"c":"comissao","o":"200...","p":null,...}
     lemos linha a linha e pegamos só as 4 chaves necessárias, com regex — sem JSON.parse do todo */
  const rl = readline.createInterface({ input: fs.createReadStream(arq, { encoding: 'utf8' }), crlfDelay: Infinity });
  let n = 0, buf = '';
  for await (const linha of rl) {
    /* o arquivo é gravado com JSON.stringify(obj, null, 2): cada tarifa ocupa várias linhas.
       Acumulamos até fechar a chave e então extraímos. */
    buf += linha;
    if (buf.indexOf('}') < 0) continue;
    const mv = /"v"\s*:\s*(-?[\d.]+)/.exec(buf);
    const mc = /"c"\s*:\s*"([^"]*)"/.exec(buf);
    if (mv && mc) {
      const cat = mc[1];
      const mt = /"t"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(buf);
      if (CATS_PEDIDO.has(cat) || cat === 'frete') {
        const mo = /"o"\s*:\s*"?([^",}]*)"?/.exec(buf);
        const mp = /"p"\s*:\s*"?([^",}]*)"?/.exec(buf);
        const mrc = /"rc"\s*:\s*(-?[\d.]+)/.exec(buf);
        const ms = /"s"\s*:\s*"([^"]*)"/.exec(buf);
        somador.soma({ v: Number(mv[1]) || 0, c: cat, t: mt ? mt[1] : '',
          o: mo && mo[1] !== 'null' ? mo[1] : null, p: mp && mp[1] !== 'null' ? mp[1] : null,
          rc: mrc ? Number(mrc[1]) : null, s: ms ? ms[1] : null });
      }
      n++;
    }
    buf = '';
  }
  const { com, fre } = somador.fecha();
  return { com, fre, tarifas: n, versao: VERSAO_DO_MAPA };
}

/** Mapa pronto: usa o índice em disco quando válido, senão monta e grava. */
async function mapas(cacheDir, opcoes) {
  const o = opcoes || {};
  if (!o.forcar && indiceValido(cacheDir)) {
    try {
      const m = JSON.parse(fs.readFileSync(arqMapa(cacheDir), 'utf8'));
      if (m && m.com && m.fre && m.versao === VERSAO_DO_MAPA) return Object.assign(m, { doIndice: true });
    } catch (e) { /* índice corrompido: remonta */ }
  }
  const m = await montar(cacheDir);
  try { require('./escrita-atomica').gravarAtomico(arqMapa(cacheDir), JSON.stringify(m)); } catch (e) {}
  return Object.assign(m, { doIndice: false });
}

module.exports = { mapas, montar, indiceValido, entraNaComissao, novoSomador, VERSAO_DO_MAPA };
