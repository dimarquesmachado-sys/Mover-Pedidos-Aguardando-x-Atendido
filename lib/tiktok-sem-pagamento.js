'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/tiktok-sem-pagamento.js — A VENDA ANTIGA DO TIKTOK QUE NUNCA FOI PAGA: O QUE HOUVE COM ELA (30/12/2026 — F6 de docs/NORTE-FINANCAS.md)

   O caso do dono, em 30/12: uma amostra de R$ 997,90 que a transportadora do TikTok perdeu ("Cancelado por TikTok, Pacote perdido"). "deveria ter um reembolso ou algo do tipo". O TikTok
   paga a venda uns dias depois da entrega; a que tem mais de 45 dias e não está em extrato nenhum foi cancelada, foi perdida, ou ele está devendo. Aqui se pergunta, uma por uma.

   E A COMPENSAÇÃO TEM OUTRO NÚMERO. O dinheiro do pacote perdido vem no extrato como AJUSTE (`LOGISTICS_REIMBURSEMENT`), sem `order_id`: o pedido vai em `adjustment_order_id`. O financeiro
   (lib/tiktok-financeiro) só guarda o que tem `order_id`, então ele passava sem ninguém ver. Aqui os ajustes são lidos à parte, cada extrato uma vez. O que soma zero também é aberto:
   uma compensação e uma cobrança do mesmo valor se anulam no total (Codex #2550).

   E O EXTRATO TRAZ A VENDA ZERADA. Na 1ª leitura de verdade (30/12), nenhuma das 5.464 vendas antigas da Girassol estava fora do extrato: a perdida e a cancelada vêm nele com receita zero. Estar no extrato não é
   ter sido paga: paga é a que trouxe receita, ou dinheiro.

   E QUEM DIZ O QUE FOI PAGO É O PEDIDO. O reembolso de uma venda vem noutro extrato com o mesmo número e o mesmo tipo dela (ORDER), e o financeiro guarda uma linha só: a que ele lê por último fica no
   lugar da outra. A amostra de R$ 997,90 devolvida em julho aparecia com −932,03, que é só a volta do que tinha sido pago. Por isso, de cada venda da lista se pergunta ao TikTok todos os lançamentos dela
   (`/finance/<versão>/orders/<pedido>/statement_transactions`): a soma é o que ela deixou. A que deixou dinheiro foi paga, e sai da lista.

   Só leitura no TikTok (GET). Do pedido, que vem com os dados do comprador, só fica: a situação, o motivo e quem cancelou, se é amostra, e se foi coletado e entregue.

     coletar(empresa, o) → { vendas, por: { <veredito>: { n, valor } }, ajustes, pagas? (as que os lançamentos do pedido mostram que foram pagas: saíram da lista), diferentes? (em que o financeiro guardado diz outro valor), incompletos?, furado? (o financeiro não terminou de ler: pode ter venda paga no meio), sem_numero?, erro? } | { pulado }     o.supaReq: o histórico de vendas (padrão: lib/supabase)
     ler(empresa) → { ok, tem, em, furado, incompletos (extratos em que falta ler os ajustes), vendas: [{ pedido, bling, dia, valor, veredito, motivo, situacao, quem_cancelou, amostra, compensado, no_extrato (o que os extratos somam nela; null: não está em nenhum), lancamentos: [{ dia, valor }] | null (o TikTok não respondeu os lançamentos dela: o no_extrato é o do financeiro guardado) }], ajustes: { <tipo>: { n, valor } },
          compensacoes: [{ dia, pedido, tipo, valor }] (só o reembolso e a compensação: o acerto de saldo devedor não é), campos } | { ok: false, erro }     em centavos
        veredito: perdida | entregue (as duas: cobrar do TikTok) | cancelada_depois (saiu e foi cancelada: a peça voltou?) | cancelada_antes (nada a receber) | devolvida (o comprador foi reembolsado) | andando | compensada | nao_sei
     ligado(empresa) → o TikTok está conectado nela, e o financeiro dele já foi lido? · texto(coleta) · daEmpresa(empresa, o?) · depoisDoDeploy(o?)
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path'), CONTA = require('./vendas-fora-da-conta');   /* 01/01: a devolvida e a cancelada que saíram do dashboard continuam aqui */
const DIA = 864e5, ESPERA_DIAS = 45, VOLTA = 400, POR_PAGINA = 50, MAX_PAGINAS = 40, ESPERAS = [5000, 15000, 30000], FORMATO = 3, VERSOES = ['202309', '202501'];
const pasta = () => process.env.TIKTOK_CACHE_DIR || '/data', arquivo = (e) => path.join(pasta(), '_tiktok_sem_pagamento_' + e + '.json'), objeto = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const cent = (v) => { if (v == null || v === '') return null; const n = Number(v); return Number.isFinite(n) ? Math.round(n * 100) : null; }, diaSP = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const limitado = (r) => !!r && (r.http === 429 || /too many requests/i.test(String((r.corpo && r.corpo.message) || ''))), conectada = (e, o) => !!(o.conectada ? o.conectada(e) : require('../tiktok-oauth').lerToken(e));
function abrir(a, padrao) { let j; try { j = JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { if (e && e.code === 'ENOENT') return padrao; throw new Error('não li o que estava guardado do TikTok: ' + ((e && e.message) || e)); } if (!objeto(j)) throw new Error('o que estava guardado do TikTok está estragado'); return j; }
/* "Package received but missing item" é o comprador dizendo que faltou uma peça, e não pacote perdido */
const PERDIDO = /perdid|extravi|\blost\b|missing (package|parcel)|(package|parcel)( is| was)? missing/i, COMPENSA = /REIMBURSE|COMPENSAT/;

/* o que o pedido diz → { veredito, ... }. `compensado`: o que já veio de ajuste a favor, em centavos. `devolvida`: o comprador abriu devolução, ou foi reembolsado pelo extrato */
function julgar(p, compensado, devolvida) {
  const base = { situacao: null, motivo: null, quem_cancelou: null, amostra: false, compensado }; if (!objeto(p) || !p.status) return Object.assign(base, { veredito: compensado > 0 ? 'compensada' : 'nao_sei' });
  const situacao = String(p.status).toUpperCase(), t = (x) => (x == null || x === '' ? null : String(x).slice(0, 120)), itens = Array.isArray(p.line_items) ? p.line_items.filter(objeto) : [], motivo = t(p.cancel_reason) || t(itens.map((x) => x.cancel_reason).find(Boolean));
  const r = Object.assign(base, { situacao, motivo, quem_cancelou: t(p.cancellation_initiator), amostra: p.is_sample_order === true }), saiu = require('./checkout/rotas-cancelados-mkt').classificarTikTok(p).sinais.length > 0;
  const perdido = PERDIDO.test(motivo || '') || itens.some((x) => /LOST/.test(String(x.package_status || '') + String(x.display_status || '')));
  return Object.assign(r, { veredito: compensado > 0 ? 'compensada' : perdido ? 'perdida' : situacao === 'CANCELLED' ? (saiu ? 'cancelada_depois' : 'cancelada_antes') : p.delivery_time || situacao === 'DELIVERED' || situacao === 'COMPLETED' ? (devolvida ? 'devolvida' : 'entregue') : 'andando' });
}

/* os lançamentos de um pedido em todos os extratos → { l: [{ dia, valor }] } | { erro }. As versões da rota dão o mesmo com nomes diferentes: vale a primeira que se consegue ler (e ela fica sendo a usada) */
function lancamentos(d) {
  if (!objeto(d)) return null; const l = [d.statement_transactions, d.sku_transactions, d.transactions].find(Array.isArray); if (!l) return null; const por = new Map();
  for (const t of l) { const v = objeto(t) ? cent(t.settlement_amount) : null; if (v === null) return null; const k = String(t.statement_id || t.statement_time || ''), q = Number(t.statement_time) || 0, x = por.get(k) || { dia: q ? diaSP(q * 1000) : null, valor: 0 }; x.valor += v; por.set(k, x); }
  return [...por.values()].sort((a, b) => String(a.dia).localeCompare(String(b.dia)));
}
async function doPedidoNoExtrato(pede, pedido, g) {
  let porque = null; for (const v of [g.versao, ...VERSOES].filter((x, i, l) => x && l.indexOf(x) === i)) {
    let r = null; try { r = await pede('/finance/' + v + '/orders/' + encodeURIComponent(pedido) + '/statement_transactions', {}); } catch (e) { porque = porque || String((e && e.message) || e); continue; }
    const c = r && r.corpo, l = r && r.ok && c && c.code === 0 ? lancamentos(c.data) : null; if (l) { g.versao = v; return { l }; }
    if (c && c.code === 0 && objeto(c.data)) g.campos_do_pedido = Object.keys(c.data).sort();   /* só os nomes dos campos: pra saber o que mudou */
    porque = porque || ((c && c.code !== 0 && c.message) || 'HTTP ' + (r && r.http) + ', resposta que não dá pra ler');
  }
  return { erro: 'lançamentos do pedido: ' + porque };
}
/* a chamada ao TikTok que espera o limite de chamadas dele passar e pede de novo (a mesma das vendas desfeitas: lib/tiktok-vendas-desfeitas) */
function comEspera(empresa, o) {
  const chamar = (o && o.chamar) || require('../tiktok-oauth').chamar, espera = (o && o.espera) || ((ms) => new Promise((k) => setTimeout(k, ms)));
  return async (c, p) => { let r = null; for (let t = 0; ; t++) { r = await chamar(c, p, {}, empresa); if (!limitado(r) || t >= ESPERAS.length) return r; await espera(ESPERAS[t]); } };
}
const andando = new Map();
function coletar(empresa, o) { if (!andando.has(empresa)) andando.set(empresa, _coletar(empresa, o || {}).finally(() => andando.delete(empresa))); return andando.get(empresa); }
async function _coletar(empresa, o) {
  if (!conectada(empresa, o)) return { pulado: 'TikTok não conectado nesta empresa' };
  const fin = financeiro(empresa); if (!fin) return { pulado: 'o financeiro do TikTok ainda não foi lido' };
  const g = Object.assign({ ajustes: {}, extratos: {}, campos: null }, abrir(arquivo(empresa), {})), agora = (o.agora || Date.now)(), chamar = o.chamar || require('../tiktok-oauth').chamar, espera = o.espera || ((ms) => new Promise((k) => setTimeout(k, ms)));
  const grava = () => require('./escrita-atomica').gravarAtomico(arquivo(empresa), JSON.stringify(g)), pede = comEspera(empresa, { chamar, espera });

  /* 1. os ajustes: cada extrato uma vez, e primeiro os que dizem ter algum. O que não se leu inteiro fica pra próxima, mas o ajuste que se leu dele já vale (é guardado pelo número: relido, não dobra) */
  let erro = null, falhas = 0, abertos = 0; const tem = (st) => (Math.abs(Number(st.ajuste) || 0) >= 0.01 ? 0 : 1), porLer = () => Object.values(fin.extratos).filter((st) => objeto(st) && st.id && !g.extratos[st.id]);
  for (const st of porLer().sort((a, b) => tem(a) - tem(b))) {
    if (++abertos % 25 === 0) grava(); const vistos = new Set(); let token = '', inteiro = false, sobrou = false;
    try { for (let pag = 0; pag < MAX_PAGINAS; pag++) {
      const r = await pede('/finance/202309/statements/' + st.id + '/statement_transactions', Object.assign({ page_size: String(POR_PAGINA), sort_field: 'order_create_time' }, token ? { page_token: token } : {})), c = r && r.corpo, l = c && objeto(c.data) ? (c.data.statement_transactions == null && !c.data.next_page_token && tem(st) ? [] : c.data.statement_transactions) : null;   /* sem a lista: vazio, se ele mesmo diz que não tem ajuste */
      if (!r || !r.ok || !c || c.code !== 0 || !Array.isArray(l)) throw new Error('ajustes do extrato: ' + ((c && c.code !== 0 && c.message) || 'HTTP ' + (r && r.http) + ', resposta que não dá pra ler'));
      let daqui = 0; for (const t of l) {
        if (!objeto(t)) continue; const id = String(t.id || t.adjustment_id || t.order_id || ''); if (vistos.has(id)) continue; vistos.add(id); daqui++; if (String(t.order_id || '').trim()) continue;
        if (!g.campos) g.campos = Object.keys(t).sort();   /* só os nomes dos campos: pra conferir com a documentação */
        const v = cent(t.settlement_amount), valor = v === null ? cent(t.adjustment_amount) : v; if (!id || valor === null) { sobrou = true; continue; }
        g.ajustes[id] = { tipo: String(t.type || '').toUpperCase(), pedido: String(t.adjustment_order_id || t.associated_order_id || '').trim(), valor, quando: Number(st.quando) || null };
      }
      token = c.data.next_page_token || ''; if (!token) { inteiro = true; break; } if (!daqui) break; await espera(200);   /* a mesma página de novo: não dá pra dizer que leu tudo */
    } } catch (e) { erro = String((e && e.message) || e).slice(0, 160); if (++falhas >= 3) break; continue; }   /* um extrato que nunca responde não segura os outros; três seguidos, é o TikTok que não está respondendo */
    falhas = 0; if (!inteiro || sobrou) continue; g.extratos[st.id] = 1; await espera(200);
  }
  const incompletos = g.incompletos = porLer().length; grava();   /* fica guardado: quem lê depois tem que saber que pode faltar compensação (Codex #2550) */

  /* o financeiro que não terminou a última leitura pode ter deixado um extrato pra trás: a venda dele pareceria não paga, e isso é dito */
  const furado = !fin.ok_em || fin.ok_em !== fin.atualizado || fin.truncou_paginas === true;

  /* 2. as vendas de mais de 45 dias que não estão em extrato nenhum. A de antes do primeiro extrato lido fica de fora: pode ter sido paga num que nunca se leu */
  const comeco = Math.min(...Object.values(fin.extratos).map((x) => Number(x && x.quando) || Infinity)), de = [diaSP(agora - VOLTA * DIA), Number.isFinite(comeco) ? diaSP(comeco * 1000) : null].filter(Boolean).sort().pop(), ate = diaSP(agora - ESPERA_DIAS * DIA), porPedido = new Map();
  const supaReq = o.supaReq || require('./supabase').para(empresa).req, base = 'vendas_historico?empresa=' + CONTA.filtroDe(CONTA.empresasDe(empresa)) + '&canal=eq.tiktok&data_venda=gte.' + de + '&data_venda=lte.' + ate; let depois = null, semNumero = 0;
  for (;;) {
    const r = await supaReq(empresa, 'GET', base + (depois === null ? '' : '&id=gt.' + encodeURIComponent(String(depois))) + '&select=id,numero_pedido,numero_loja,data_venda,valor_produto&order=id.asc&limit=1000', null); let l = null; try { l = r && r.ok ? JSON.parse(r.body || 'null') : null; } catch (e) { l = null; }
    if (!Array.isArray(l) || l.some((x) => !x || x.id == null)) throw new Error('não li o histórico de vendas (' + ((r && r.status) || 'sem resposta') + ')');
    for (const x of l) { const n = String(x.numero_loja || '').trim(); if (!/^\d{10,}$/.test(n)) { semNumero++; continue; } const v = porPedido.get(n) || { pedido: n, bling: x.numero_pedido == null ? null : String(x.numero_pedido), dia: String(x.data_venda).slice(0, 10), valor: 0 }; const c = cent(x.valor_produto); v.valor = v.valor === null || c === null ? null : v.valor + c; porPedido.set(n, v); }
    if (l.length < 1000) break; depois = l[l.length - 1].id;
  }
  const no = (n) => (Object.prototype.hasOwnProperty.call(fin.pedidos, n) && objeto(fin.pedidos[n]) ? fin.pedidos[n] : null), paga = (n) => { const x = no(n); return !!x && !x.so_ajuste && ((Number(x.receita) || 0) > 0 || (Number(x.repasse) || 0) > 0); }, faltam = [...porPedido.values()].filter((v) => !paga(v.pedido));

  /* 3. o que o TikTok diz de cada uma */
  const c = faltam.length ? await require('./checkout/rotas-cancelados-mkt').leitura({ tiktokConta: empresa, tiktokOAuth: () => ({ chamar: (cam, p) => pede(cam, p) }) }).consultarTikTok(faltam.map((v) => v.pedido)) : { porId: {} };
  if (c.erro) return { erro: [erro, c.erro].filter(Boolean).join(' · ') };   /* não se sabe o que houve com elas: o que estava guardado continua */
  const doPedido = (n) => Object.values(g.ajustes).filter((a) => a.pedido === n && !/BILL_PAYMENT/.test(a.tipo)).reduce((s, a) => s + a.valor, 0) + ((no(n) && cent(no(n).ajustes_depois)) || 0);
  const dv = abrir(path.join(pasta(), '_tiktok_devolucoes_' + empresa + '.json'), {}).devolucoes, voltou = new Set(Object.values(objeto(dv) ? dv : {}).filter((d) => objeto(d) && d.order_id && !/CANCEL|REJECT/i.test(String(d.status || ''))).map((d) => String(d.order_id))), devolvida = (n) => voltou.has(n) || (Number(no(n) && no(n).reembolso_cliente) || 0) > 0;
  const lista = []; let seguidas = 0, pagas = 0, diferentes = 0;
  for (const v of faltam) {
    const guardado = no(v.pedido) && !no(v.pedido).so_ajuste ? cent(no(v.pedido).repasse) : null; Object.assign(v, julgar(c.porId[v.pedido], doPedido(v.pedido), devolvida(v.pedido)), { no_extrato: guardado, lancamentos: null }); lista.push(v);
    if (seguidas >= 3) continue; const x = await doPedidoNoExtrato(pede, v.pedido, g); await espera(150);   /* três seguidos sem resposta: é o TikTok que não está respondendo */
    if (!x.l) { seguidas++; erro = erro || x.erro.slice(0, 160); continue; } seguidas = 0; const soma = x.l.reduce((k, y) => k + y.valor, 0); if (guardado !== null && guardado !== soma) diferentes++;
    if (soma > 0 && v.veredito !== 'compensada') { pagas++; lista.pop(); continue; } Object.assign(v, { no_extrato: x.l.length ? soma : null, lancamentos: x.l });
  }
  g.vendas = lista.sort((a, b) => (b.valor || 0) - (a.valor || 0) || a.pedido.localeCompare(b.pedido)); Object.assign(g, { em: agora, de, ate, formato: FORMATO, conferidas: porPedido.size, furado }); grava();
  const por = {}; for (const v of g.vendas) { const x = por[v.veredito] || (por[v.veredito] = { n: 0, valor: 0 }); x.n++; x.valor += v.valor || 0; }
  return Object.assign({ vendas: g.vendas.length, conferidas: porPedido.size, por, ajustes: Object.keys(g.ajustes).length }, pagas ? { pagas } : {}, diferentes ? { diferentes } : {}, incompletos ? { incompletos } : {}, furado ? { furado } : {}, semNumero ? { sem_numero: semNumero } : {}, erro ? { erro } : {});
}
function ler(empresa) {
  let g; try { g = abrir(arquivo(empresa), {}); } catch (e) { return { ok: false, erro: e.message }; }
  const ajustes = {}; for (const a of Object.values(objeto(g.ajustes) ? g.ajustes : {})) { const x = ajustes[a.tipo || 'SEM_TIPO'] || (ajustes[a.tipo || 'SEM_TIPO'] = { n: 0, valor: 0 }); x.n++; x.valor += a.valor; }
  return { ok: true, tem: Array.isArray(g.vendas), em: g.em || null, furado: g.furado === true, incompletos: g.incompletos || 0, de: g.de || null, ate: g.ate || null, vendas: Array.isArray(g.vendas) ? g.vendas : [], ajustes, campos: g.campos || null,
    compensacoes: Object.values(objeto(g.ajustes) ? g.ajustes : {}).filter((a) => a.valor > 0 && COMPENSA.test(a.tipo)).map((a) => ({ dia: a.quando ? diaSP(a.quando * 1000) : null, pedido: a.pedido || null, tipo: a.tipo, valor: a.valor })).sort((a, b) => String(b.dia).localeCompare(String(a.dia)) || b.valor - a.valor) };
}
const DIZ = { perdida: 'perdida(s) no transporte', entregue: 'entregue(s) e não paga(s)', cancelada_depois: 'cancelada(s) depois de sair', cancelada_antes: 'cancelada(s) antes de sair', devolvida: 'devolvida(s) ou reembolsada(s)', andando: 'ainda em andamento', compensada: 'já compensada(s)', nao_sei: 'que o TikTok não mostra' };
const rs = (c) => 'R$ ' + (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function texto(r) {
  if (r.pulado) return 'PULADO: ' + r.pulado; if (r.erro && r.vendas === undefined) return 'erro: ' + r.erro;
  return (r.erro || r.incompletos || r.furado ? 'PARCIAL: ' : '') + r.vendas + ' de ' + r.conferidas + ' venda(s) com mais de ' + ESPERA_DIAS + ' dias sem pagamento' + Object.keys(DIZ).filter((k) => r.por[k]).map((k) => ' · ' + r.por[k].n + ' ' + DIZ[k] + ' (' + rs(r.por[k].valor) + ')').join('') + (r.pagas ? ' · ' + r.pagas + ' que os lançamentos do pedido mostram paga(s), fora da lista' : '') + (r.diferentes ? ' · ' + r.diferentes + ' em que o financeiro guardado diz outro valor' : '') + ' · ' + r.ajustes + ' ajuste(s) lido(s)' + (r.incompletos ? ' · ' + r.incompletos + ' extrato(s) que não li até o fim' : '') + (r.furado ? ' · o financeiro do TikTok não terminou a última leitura: pode ter venda paga aqui no meio' : '') + (r.sem_numero ? ' · ' + r.sem_numero + ' linha(s) sem o número do pedido no TikTok' : '') + (r.erro ? ' · ' + r.erro : '');
}
/* depois do deploy: a empresa que ainda não tem a lista, ou que tem a de um formato antigo; e toda madrugada (lib/checkout/noturna-empresa) */
const daEmpresa = (empresa, o) => ({ empresa, jaRodou: () => { try { return !conectada(empresa, o || {}) || abrir(arquivo(empresa), {}).formato === FORMATO; } catch (e) { return false; } }, rodar: async () => texto(await coletar(empresa, o)) });
const depoisDoDeploy = (o) => require('./checkout/rotinas-do-deploy').cada({ rotina: 'vendas do TikTok sem pagamento', servico: 'tiktok', rotulo: 'TikTok sem pagamento', pecas: require('./empresas').lista().map((e) => daEmpresa(e, o)) });
/* conectada, e com o financeiro já lido (é dele que se sabe o que foi pago): sem isso não há o que conferir, e a madrugada não ganha uma etapa "pulada" toda noite */
const financeiro = (e) => { const f = abrir(path.join(pasta(), '_tiktok_financeiro_' + e + '.json'), null); return f && objeto(f.pedidos) && objeto(f.extratos) && Object.keys(f.extratos).length ? f : null; }, ligado = (e, o) => { if (!conectada(e, o || {})) return false; try { return !!financeiro(e); } catch (x) { return true; } };   /* o que não se lê é dito pela etapa */
module.exports = { comEspera, coletar, ligado, ler, julgar, texto, daEmpresa, depoisDoDeploy, arquivo, ESPERA_DIAS, FORMATO };
