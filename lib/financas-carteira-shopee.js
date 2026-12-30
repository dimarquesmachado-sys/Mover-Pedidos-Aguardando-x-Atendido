'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/financas-carteira-shopee.js — O DINHEIRO DA SHOPEE: O QUE ESTÁ NA CARTEIRA E O QUE CAIU NO BANCO (28/12/2026 — F6 de docs/NORTE-FINANCAS.md)

   O dono: "pra verificar … se realmente tão pagando o q dizem pagar … hj a gente fica só na confiança". A Shopee põe o dinheiro de cada venda na carteira dela, e ele só chega no banco
   quando alguém saca (ou no saque automático). No extrato do banco ela não se chama Shopee: é "MAREE INSTI…" ou "SHPP BRASIL", a instituição de pagamento dela (CNPJ 38.372.267).
   Por isso ninguém percebia o dinheiro parado. O que entrou e saiu da carteira já é guardado toda noite (lib/shopee-devolucoes › coletarCarteira); aqui ele vira saldo e saques conferidos.

     ler(CACHE_DIR) → { ok, tem, transacoes: [{ quando (ms), dia, tipo, valor (centavos, com sinal), depois }], desde, ate } | { ok: false, erro }
        desde/ate: o que a coleta garante que está inteiro (null: a coleta ainda não provou)
     saldo(transacoes) → { valor, em } | null     o saldo que a Shopee escreve depois do último lançamento, e SÓ se ele fecha com o de antes. Senão, não se sabe
     conferir(transacoes, contas, garante?, semLer? [{ conta, numero (null: não se sabe), de, ate }]: os extratos guardados que não se leu) → { saques: [{ dia, valor, que, no?, faltam? }], soltos: [{ conta, dia, valor }] }     do mais novo pro mais velho. `que`:
        'caiu'      { no: { conta, dia } } achado no extrato: mesmo valor, até 5 dias depois
        'voltou'    o saque que a Shopee desfez (o dinheiro voltou pra carteira)
        'espera'    { faltam: ['2026-12'] } falta o extrato de algum banco naqueles dias (ou não há extrato de banco nenhum: [])
                    { carteira: true } `garante(de, ate)` diz que a leitura da carteira não cobre aqueles dias: ele pode ter voltado sem a gente saber
        'nao_caiu'  o extrato cobre os dias, e o dinheiro não está lá: é pra olhar
        soltos: o que a Shopee mandou pro banco e não tem saque na carteira
     porMes(transacoes, ano) → [{ mes, entrou, saiu, sacado }]     entrou: vendas liberadas; saiu: anúncio, ajuste e devolução; sacado: já sem o que voltou
     parado(ler(…), hoje) → { valor (null: não se provou), saque: dia | null (nenhum desde o começo do que a coleta garante), desde, dias, lido } | null     10 dias ou mais sem saque, com R$ 100 ou mais lá
     resumo(ler(…), contas, ano, semLer?) → o que a tela mostra: tudo isso, e o último saque de todos os anos
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path'), { diaReal, faltaEm } = require('./financas-transferencias');
const CARTEIRAS = ['mercado-pago', 'magalu-pay', 'btg'];   /* a Shopee paga em banco: o extrato das outras carteiras, e o da conta investimento, não prova nem desmente */
const FOLGA = 5, QUEM_PAGA = /(^|\D)0{0,3}38\.?372\.?267|\b(maree|shpp|shopee)\b/i;
const diaDe = (ms) => new Date(ms - 3 * 3600000).toISOString().slice(0, 10), ehSaque = (t) => /^WITHDRAWAL/i.test(t.tipo), dias = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5, mais = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);

function ler(CACHE_DIR) {
  let j; try { j = JSON.parse(fs.readFileSync(path.join(CACHE_DIR, '_shopee_carteira.json'), 'utf8')); } catch (e) { return e && e.code === 'ENOENT' ? { ok: true, tem: false, transacoes: [], desde: null, ate: null } : { ok: false, erro: 'não li a carteira da Shopee guardada (' + ((e && e.code) || 'arquivo estragado') + ')' }; }
  const t = j && j.transacoes; if (!t || typeof t !== 'object' || Array.isArray(t)) return { ok: false, erro: 'a carteira da Shopee guardada está estragada' };
  const transacoes = Object.values(t).filter((x) => x && Number(x.quando) > 0 && Number.isFinite(Number(x.valor))).map((x) => ({ id: String(x.id || ''), quando: Number(x.quando) * 1000, dia: diaDe(Number(x.quando) * 1000), tipo: String(x.tipo || ''), valor: Math.round(Number(x.valor) * 100), depois: Number.isFinite(x.saldo_depois) ? Math.round(x.saldo_depois * 100) : null }))
    .sort((a, b) => a.quando - b.quando || a.id.length - b.id.length || (a.id < b.id ? -1 : 1));
  const data = (v) => (Number.isFinite(Date.parse(v)) ? new Date(Date.parse(v)).toISOString() : null);
  return { ok: true, tem: transacoes.length > 0, transacoes, desde: data(j.ok_desde), ate: data(j.ok_ate || j.ok_em) };
}

/* o saldo no fim de um grupo (os lançamentos do mesmo segundo, que não têm ordem entre si): cada um sai de um saldo e chega noutro, e o fim é onde se chega uma vez a mais do que se sai.
   Faltando o saldo de um deles, voltando ao ponto de partida, ou com um pedaço solto do resto (faltou lançamento no meio), não se sabe qual é o último (Codex #2299) */
function fimDo(g) {
  if (g.some((x) => x.depois === null)) return null;
  const n = new Map(), anda = (v, q) => n.set(v, (n.get(v) || 0) + q); for (const x of g) { anda(x.depois, 1); anda(x.depois - x.valor, -1); }
  /* todos ligados num caminho só */
  const visto = new Set([g[0].depois]); for (let antes = 0; antes !== visto.size;) { antes = visto.size; for (const x of g) { const de = x.depois - x.valor; if (visto.has(de) || visto.has(x.depois)) { visto.add(de); visto.add(x.depois); } } }
  if (visto.size !== n.size) return null;
  const sobra = [...n].filter(([, q]) => q !== 0); return sobra.length === 2 && sobra.some(([, q]) => q === -1) && sobra.some(([, q]) => q === 1) ? sobra.find(([, q]) => q === 1)[0] : null;
}
/* o campo do saldo pode faltar, e a coleta de antes de 28/12 guardava isso como zero: zero sozinho não prova nada (Codex #2299). A conta parte do último saldo que não é zero e soma o
   que veio depois: tem que dar o que a Shopee escreve no último */
const ATRAS = 50;
function saldo(transacoes) {
  const g = []; for (const x of transacoes) if (x.valor !== 0) { const u = g[g.length - 1]; if (u && u[0].quando === x.quando) u.push(x); else g.push([x]); }
  const ult = g.length - 1, fim = ult > 0 ? fimDo(g[ult]) : null; if (fim === null) return null;
  for (let i = ult - 1, soma = g[ult].reduce((s, x) => s + x.valor, 0); i >= 0 && i >= ult - ATRAS; i--) { const de = fimDo(g[i]); if (de) return de + soma === fim ? { valor: fim, em: new Date(g[ult][0].quando).toISOString() } : null; soma += g[i].reduce((s, x) => s + x.valor, 0); }
  return null;
}

const daShopee = (x) => x.valor > 0 && !x.t && QUEM_PAGA.test(x.detalhe);
const bancosDe = (contas) => contas.filter((c) => !CARTEIRAS.includes(c.conta));
/* os saques `a`, os depósitos `b` e as devoluções `v` do MESMO valor, cada um na ordem do tempo. A Shopee não diz qual saque cada devolução desfez. Entre todos os jeitos de juntar, fica
   o que explica mais devoluções, depois o que acha mais saques no banco, depois o de menor espera e, dando no mesmo, o que desfaz o mais novo (Codex #2299). Trocar dois pares cruzados
   nunca piora, então basta andar em ordem: `m[k][c]` é o melhor com os k primeiros depósitos e as c primeiras devoluções. → [{ s, e? }]: com `e`, o depósito dele; sem, foi desfeito */
const ganha = (x, y) => (y.c - x.c || y.n - x.n || x.d - y.d || y.novo - x.novo) > 0;
function juntar(a, b, v) {
  let m = Array.from({ length: b.length + 1 }, () => Array.from({ length: v.length + 1 }, () => ({ c: 0, n: 0, d: 0, novo: 0, par: null })));
  a.forEach((s, i) => {
    const novo = m.map((l) => l.slice());
    for (let k = 0; k <= b.length; k++) for (let c = 0; c <= v.length; c++) {
      let r = m[k][c]; const melhor = (y) => { if (ganha(r, y)) r = y; };
      if (k) { melhor(novo[k - 1][c]); const d = dias(s.dia, b[k - 1].dia), p = m[k - 1][c]; if (d >= 0 && d <= FOLGA) melhor({ c: p.c, n: p.n + 1, d: p.d + d, novo: p.novo, par: [{ s, e: b[k - 1] }, p] }); }
      if (c) { melhor(novo[k][c - 1]); const p = m[k][c - 1]; if (s.quando <= v[c - 1]) melhor({ c: p.c + 1, n: p.n, d: p.d, novo: p.novo + i, par: [{ s }, p] }); }
      novo[k][c] = r;
    }
    m = novo;
  });
  const pares = []; for (let p = m[b.length][v.length]; p.par; p = p.par[1]) pares.push(p.par[0]); return pares;
}
/* os meses de extrato que faltam pra dizer que o dinheiro mandado naquele dia não caiu em banco nenhum (29/12: o TikTok usa a mesma conta, lib/financas-repasse-tiktok). `serve`: que extrato guardado
   e ainda não lido pode ter o dinheiro */
function extratosQueFaltam(bancos, semLer, dia, serve = (d) => !CARTEIRAS.includes(d.conta)) {
  const alcanca = (c) => faltaEm(c, { x: { valor: -1 }, dia }), meses = [dia.slice(0, 7), mais(dia, FOLGA).slice(0, 7)];
  /* o extrato guardado que ainda não foi lido, ou que não se conseguiu ler, pode ser o que tem o dinheiro (Codex #2299). A não ser que se saiba o número da conta dele, e os mesmos dias dessa conta
     já tenham vindo por outro: no mesmo banco pode haver duas contas */
  const fechados = semLer.filter((d) => serve(d) && !bancos.some((c) => c.conta === d.conta && !!d.numero && c.numero === d.numero && !alcanca(c))).flatMap((d) => meses.filter((m) => d.de === null || (d.de <= m && m <= d.ate)));
  return [...new Set(bancos.map(alcanca).filter(Boolean).concat(fechados))].sort();
}
function conferir(...a) { const r = comHora(...a); for (const s of r.saques) delete s.quando; return r; }
function comHora(transacoes, contas, garante = () => true, semLer = []) {
  const bancos = bancosDe(contas), caiu = bancos.flatMap((c) => c.meses.flatMap((m) => m.linhas.filter(daShopee).map((x) => ({ x, conta: c.conta, dia: diaReal(x) })))), usado = new Set();
  const mexe = transacoes.filter((t) => ehSaque(t) && t.valor), saques = mexe.filter((t) => t.valor < 0).map((t) => ({ dia: t.dia, quando: t.quando, valor: -t.valor, que: null }));
  for (const valor of new Set(saques.map((s) => s.valor))) {
    const b = caiu.filter((k) => k.x.valor === valor).sort((x, y) => x.dia.localeCompare(y.dia)), v = mexe.filter((t) => t.valor === valor).map((t) => t.quando);
    for (const { s, e } of juntar(saques.filter((x) => x.valor === valor), b, v)) { if (e) { usado.add(e); s.no = { conta: e.conta, dia: e.dia }; } s.que = e ? 'caiu' : 'voltou'; }
  }
  for (const s of saques) if (s.que === null) { const faltam = extratosQueFaltam(bancos, semLer, s.dia);
    if (!bancos.length || faltam.length) { s.que = 'espera'; s.faltam = faltam; } else if (!garante(s.dia, mais(s.dia, FOLGA))) { s.que = 'espera'; s.faltam = []; s.carteira = true; } else s.que = 'nao_caiu'; }
  return { saques: saques.reverse(), soltos: caiu.filter((k) => !usado.has(k)).map((k) => ({ conta: k.conta, dia: k.dia, valor: k.x.valor })) };
}
function porMes(transacoes, ano) {
  const m = new Map();
  for (const t of transacoes) { if (t.dia.slice(0, 4) !== ano || !t.valor) continue; const k = t.dia.slice(0, 7), x = m.get(k) || { mes: k, entrou: 0, saiu: 0, sacado: 0 }; if (ehSaque(t)) x.sacado -= t.valor; else x[t.valor > 0 ? 'entrou' : 'saiu'] += t.valor; m.set(k, x); }
  return [...m.values()].sort((a, b) => a.mes.localeCompare(b.mes));
}
/* tudo pra tela, do `ano` pedido. O saldo é o de agora, seja qual for o ano */
function resumo(c, contas, ano, semLer) {
  /* a coleta garante a carteira inteira, do dia `de` ao `ate`? A que falhou no meio guarda o que leu: pode ter o saque sem a devolução dele (Codex #2299) */
  const garante = (de, ate) => !!c.desde && !!c.ate && de > diaDe(Date.parse(c.desde)) && ate < diaDe(Date.parse(c.ate)), { saques, soltos } = conferir(c.transacoes, contas, garante, semLer);
  return { ok: true, tem: c.tem, ano, desde: c.desde && diaDe(Date.parse(c.desde)), ate: c.ate, saldo: saldo(c.transacoes), ultimo_saque: saques.find((s) => s.que !== 'voltou') || null, meses: porMes(c.transacoes, ano), saques: saques.filter((s) => s.dia.slice(0, 4) === ano),
    soltos: soltos.filter((s) => s.dia.slice(0, 4) === ano && garante(mais(s.dia, -FOLGA), s.dia))   /* solto só se a coleta garante os dias em que o saque dele podia estar */ };
}
/* 28/12: uma loja ficou meses sem sacar, com a retirada automática desligada na Shopee, e ninguém viu. Só se diz com a leitura em dia (a de dias atrás não sabe se já sacaram)
   e só do pedaço que a coleta garante: antes do começo dele pode ter havido saque que não se leu (Codex #2323);
   o saque que voltou não conta; sem o saldo provado, vale o que entrou depois da HORA do último saque (Codex #2323), e o valor fica sem ser dito */
const PARADO_DIAS = 10, PARADO_MINIMO = 10000, LEITURA_EM_DIA = 3;
function parado(c, hoje) {
  const lido = c.ate && diaDe(Date.parse(c.ate)), inicio = c.desde ? Date.parse(c.desde) : null; if (inicio === null || !lido || dias(lido, hoje) > LEITURA_EM_DIA) return null;
  const s = comHora(c.transacoes, []).saques.find((x) => x.que !== 'voltou' && x.quando >= inicio), corte = s ? s.quando : inicio, desde = diaDe(corte); if (dias(desde, hoje) < PARADO_DIAS) return null;
  const z = saldo(c.transacoes), tem = z ? z.valor : c.transacoes.reduce((t, x) => t + (x.quando > corte && !ehSaque(x) ? x.valor : 0), 0);
  return tem < PARADO_MINIMO ? null : { valor: z ? z.valor : null, saque: s ? s.dia : null, desde, dias: dias(desde, hoje), lido };
}
module.exports = { ler, saldo, conferir, porMes, resumo, parado, bancosDe, extratosQueFaltam };
