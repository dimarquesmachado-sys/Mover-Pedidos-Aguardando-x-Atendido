'use strict';
/* ═══ O EXTRATO DO PORTAL DA MIRAKL (LEROY): O QUE FOI COBRADO DE VERDADE (27/12/2026) ═══

   O dono, com a página da API da Mirakl na mão: "consegue baixar o leroy merlin daí?". O portal da Leroy roda na Mirakl, e ela entrega ao lojista o extrato linha por linha
   (TL02, `GET /api/sellerpayment/transactions_logs`): a venda, o frete do comprador, a comissão, a mensalidade, o estorno e o repasse. O Bling só traz 18% dos produtos, e a Leroy
   cobra 18% de produtos + frete (docs/TARIFAS-MARKETPLACES.md): aqui a comissão da venda passa a ser a cobrada, não a conta.

   SÓ LEITURA: uma rota, sempre GET. A chave da Mirakl abre tudo do lojista (preço, pedido, estoque): ela só vai no cabeçalho, só pro endereço do portal, e não segue redirecionamento.
   Do que volta se guarda uma lista fechada de campos: valores, tipos, datas e o número do pedido. O extrato não traz dado de comprador; se um dia trouxer, não passa daqui.

   As duas variáveis, por empresa, no Render: `<EMPRESA>_LEROY_TOKEN` (a chave) e `<EMPRESA>_LEROY_URL` (o endereço do portal). Sem nenhuma, a empresa não tem a rotina.
   Outro marketplace da Mirakl: uma linha em PORTAIS.

   A comissão só entra na venda se o extrato for DAQUELA venda: o mesmo número e o mesmo valor dos produtos. Com o valor diferente, ou com uma linha que não se soube ler, a venda não muda, e o texto diz quantas.

   A VENDA ESTORNADA (28/12). Duas da GOOD tinham o dinheiro todo devolvido ao cliente e seguiam no dashboard como lucro. O dono: "produto quebrado defeito q chegou cliente e a Leroy merlin fez intermediação
   e estornou o pagamento ao cliente". O que o portal FICOU da venda (a comissão, mais o que ele devolveu ao cliente, menos a comissão que devolveu à loja, mais o que cobrou à parte) entra no lugar da comissão:
   o preço, a etiqueta, o imposto da nota e o custo da peça ficam como estão, e a margem sai com o prejuízo de verdade. A peça conta como PERDIDA. O estorno de uma parte segue a mesma conta.
   Quem mostra a venda pergunta a `estornadas(empresa)` pra não chamar de tarifa o que foi devolvido ao cliente.

     acesso(empresa, canal, env?)     → null (sem as variáveis) | { falta } | { base, chave }
     lerExtrato({ fetch, base, chave, desde, pausa? }) → as linhas (só os campos da lista), ou lança
     somar(linhas)                    → { pedidos: { <número>: { venda, frete, comissao, estorno, comissao_devolvida, taxas, avulso, ja_pago?, a_receber?, incompleto?, situacao? } }, mensalidade, pago, a_receber, outros }
     daEmpresa({ empresa, CACHE_DIR, supaReq, readJson, fetch?, env?, pausa?, agora?, guardarAntes? }) → null | { rodar() → o texto da etapa, jaRodou() }
     guardado(empresa)                → { ligado (tem a rotina), extrato: o último somado | null } — o conector lê (lib/conector-leitura-leroy)
     estornadas(empresa)              → Map número da venda → { portal, estorno, ficou }: as que estão no histórico com o estorno dentro (`ficou` = o que foi gravado na comissão delas).
                                        O extrato só alcança 400 dias, e o histórico fica: por isso a lista é guardada à parte e não encolhe com ele (Codex #2315)
     28/12: cada pedido leva a `situacao` dele contra o histórico. O extrato tinha 27 vendas e o dashboard da GOOD, 26: a que falta no dashboard é dita.
     O extrato somado fica em `_mirakl-extrato.json`; o que muda no histórico é guardado ANTES em `_mirakl-extrato-antes.jsonl` */
const fs = require('fs'), path = require('path');
const { gravarAtomico } = require('../escrita-atomica');
const { repartir } = require('./magalu-historico-acerto');
const REGRA = 3;   /* mudou a regra: aumente, e tudo é refeito depois do deploy. 2 = guarda a situação de cada pedido · 3 = a venda estornada vira prejuízo (28/12) */
const PORTAIS = { leroy: { nome: 'Leroy', env: 'LEROY' } };
const HOSTS = /(^|\.)(mirakl\.net|leroymerlin\.com\.br)$/i;   /* a chave não vai pra outro endereço, nem com a variável errada no Render */
const VOLTA_DIAS = 400, POR_PAGINA = 2000, MAX_PAGINAS = 15, PAUSA_MS = 4000;   /* a Mirakl aceita 20 chamadas por minuto e 60 por hora: uma página costuma bastar */
const cent = (v) => Math.round(v * 100) / 100, num = (v) => (v == null || v === '' || !isFinite(Number(v)) ? null : Number(v)), txt = (v) => String(v == null ? '' : v).trim();
const CAMPOS = 'id,numero_pedido,numero_loja,canal,data_venda,sku,quantidade,valor_produto,valor_nota,custo,comissao,frete_vendedor,imposto,margem,comissao_fonte,frete_fonte';

/* o que cada tipo de linha é, e pra que lado o dinheiro vai na loja (+ entra, − sai). O que não está aqui vai pra `outros`, pelo nome */
const TIPOS = {
  ORDER_AMOUNT: ['venda', 1], ORDER_AMOUNT_TAX: ['venda', 1], ORDER_SHIPPING_AMOUNT: ['frete', 1], ORDER_SHIPPING_AMOUNT_TAX: ['frete', 1],
  COMMISSION_FEE: ['comissao', -1], COMMISSION_VAT: ['comissao', -1],
  REFUND_ORDER_AMOUNT: ['estorno', -1], REFUND_ORDER_AMOUNT_TAX: ['estorno', -1], REFUND_ORDER_SHIPPING_AMOUNT: ['estorno', -1], REFUND_ORDER_SHIPPING_AMOUNT_TAX: ['estorno', -1],
  REFUND_COMMISSION_FEE: ['comissao_devolvida', 1], REFUND_COMMISSION_VAT: ['comissao_devolvida', 1],
  SELLER_FEE_ON_ORDER: ['taxas', -1], SELLER_FEE_ON_ORDER_TAX: ['taxas', -1], SELLER_PENALTY_FEE: ['taxas', -1], SELLER_PENALTY_FEE_TAX: ['taxas', -1],
  MANUAL_INVOICE: ['avulso', -1], MANUAL_INVOICE_VAT: ['avulso', -1],   /* a cobrança que alguém do portal lança à mão, no nome do pedido: num estorno da GOOD, a comissão cobrada de volta */
  SUBSCRIPTION_FEE: ['mensalidade', -1], SUBSCRIPTION_VAT: ['mensalidade', -1], PAYMENT: ['pagamento', -1],
};
const DO_PEDIDO = ['venda', 'frete', 'comissao', 'estorno', 'comissao_devolvida', 'taxas', 'avulso'];

function acesso(empresa, canal, env) {
  const e = env || process.env, pre = String(empresa).toUpperCase() + '_' + PORTAIS[canal].env, chave = txt(e[pre + '_TOKEN']), url = txt(e[pre + '_URL']);
  if (!chave && !url) return null; if (!chave) return { falta: 'falta a variável ' + pre + '_TOKEN no Render (a chave da API, do portal)' }; if (!url) return { falta: 'falta a variável ' + pre + '_URL no Render (o endereço do portal)' };
  let u = null; try { u = new URL(/^[a-z]+:\/\//i.test(url) ? url : 'https://' + url); } catch (x) { u = null; }
  if (!u || u.protocol !== 'https:' || u.port || u.username || !HOSTS.test(u.hostname)) return { falta: 'a variável ' + pre + '_URL não é o endereço do portal (algo como https://xxxxx.mirakl.net)' };
  if (/[^\x21-\x7e]/.test(chave)) return { falta: 'a variável ' + pre + '_TOKEN tem espaço ou letra que não é de chave: copie de novo do portal' };
  return { base: u.origin, chave };
}

/* só o que a conta usa: o resto da resposta (referência do cliente, forma de pagamento) não entra */
const enxuta = (l) => { const e = (l && l.entities) || {}, p = e.order || {}; return { id: txt(l.id), tipo: txt(l.type), valor: num(l.amount), entrou: num(l.amount_credited), saiu: num(l.amount_debited), estado: txt(l.payment_state), dia: txt(l.date_created).slice(0, 10), pedido: txt(p.id) }; };

async function lerExtrato(o) {
  const vistas = new Map(), dorme = (ms) => new Promise((r) => setTimeout(r, o.pausa == null ? ms : o.pausa)); let token = null; const tokens = new Set();
  for (let pg = 0; ; pg++) {
    if (pg >= MAX_PAGINAS) throw new Error('o extrato tem páginas demais: nada foi usado');
    const q = new URLSearchParams({ limit: String(POR_PAGINA), date_created_from: o.desde }); if (token) q.set('page_token', token);
    let r = null, j = null;
    try { r = await o.fetch(o.base + '/api/sellerpayment/transactions_logs?' + q, { method: 'GET', headers: { Authorization: o.chave, Accept: 'application/json' }, redirect: 'error', timeout: 45000 }); }
    catch (x) { if (x && x.type === 'no-redirect') throw new Error('o portal mandou pra outro endereço: confira a variável do endereço'); throw new Error('o portal não respondeu (' + (txt(x && (x.code || x.type)) || 'rede') + ')'); }   /* a mensagem crua do node-fetch traz o endereço inteiro */
    if (r.status === 401) throw new Error('o portal não aceitou a chave (HTTP 401): copie de novo a que está no portal');
    if (r.status === 403) throw new Error('a chave não tem permissão pra ler o extrato (HTTP 403)');
    if (r.status === 429) throw new Error('o portal pediu pra esperar (HTTP 429): a próxima rodada tenta de novo');
    if (!r.ok) throw new Error('o portal respondeu HTTP ' + r.status);
    try { j = await r.json(); } catch (x) { j = null; }
    if (!j || !Array.isArray(j.data)) throw new Error('a resposta do portal não é o extrato: confira o endereço');
    for (const l of j.data) { const x = enxuta(l); if (!x.id || !x.tipo) throw new Error('o extrato veio com linha sem número ou sem tipo: nada foi usado'); vistas.set(x.id, x); }
    const prox = txt(j.next_page_token); if (!prox) return [...vistas.values()];
    if (tokens.has(prox)) throw new Error('o extrato repetiu a página: nada foi usado'); tokens.add(prox); token = prox; await dorme(PAUSA_MS);
  }
}

/* o que o portal ficou da venda estornada → o número, ou null quando o estorno não faz sentido (devolveu mais do que a venda, ou mais comissão do que cobrou) */
function ficouComEla(e, folga) {
  if (e.estorno > e.venda + e.frete + folga || e.comissao_devolvida > e.comissao + folga || e.comissao_devolvida < 0) return null;
  return cent(e.comissao + e.estorno - e.comissao_devolvida + e.taxas + e.avulso);
}
/* o valor da linha com o lado do dinheiro: o que entrou menos o que saiu; sem os dois, o valor no lado do tipo. null = não se sabe */
function valorDe(l) {
  const e = Math.abs(l.entrou || 0), s = Math.abs(l.saiu || 0); if (e || s) return cent(e - s);
  if (l.valor == null) return null; if (l.valor === 0) return 0; const t = TIPOS[l.tipo]; return t ? cent(t[1] * Math.abs(l.valor)) : null;
}
function somar(linhas) {
  const r = { pedidos: {}, mensalidade: 0, pago: 0, linhas_pagas: 0, a_receber: 0, outros: {}, sem_valor: 0 }, soma = (o, k, v) => { o[k] = cent((o[k] || 0) + v); };
  const doPedido = (l) => { const p = r.pedidos[l.pedido] || (r.pedidos[l.pedido] = Object.assign({ dia: l.dia }, Object.fromEntries(DO_PEDIDO.map((k) => [k, 0])))); if (l.dia && (!p.dia || l.dia < p.dia)) p.dia = l.dia; return p; };
  for (const l of linhas) {
    const v = valorDe(l), [grupo, lado] = TIPOS[l.tipo] || [null, 1];
    /* o pedido com uma linha sem valor, ou de tipo que não se conhece (pode ser estorno, ou outra parte da comissão), não está inteiro: ele não serve pra acertar a venda (Codex #2245) */
    if (l.pedido && (v == null || !DO_PEDIDO.includes(grupo) && grupo !== 'pagamento')) doPedido(l).incompleto = true;
    if (v == null) { r.sem_valor++; continue; }
    if (grupo === 'pagamento') { soma(r, 'pago', -v); continue; }   /* o repasse zera o saldo: não é ganho nem custo */
    const onde = l.estado === 'PAID' ? 'linhas_pagas' : l.estado === 'PENDING' || l.estado === 'PAYABLE' ? 'a_receber' : null;
    if (onde) { soma(r, onde, v); if (l.pedido) soma(doPedido(l), onde === 'a_receber' ? onde : 'ja_pago', v); }   /* (Codex #2259) por pedido também: estar no extrato não é ter sido pago */
    if (grupo === 'mensalidade') soma(r, 'mensalidade', -v);
    else if (grupo && l.pedido) soma(doPedido(l), grupo, v * lado);
    else soma(r.outros, l.tipo, v);
  }
  return r;
}

const _rodando = new Set(), _pecas = new Map();
function daEmpresa(o) {
  for (const n of ['empresa', 'CACHE_DIR', 'supaReq', 'readJson']) if (!o || !o[n]) throw new Error('mirakl-extrato: falta ' + n);
  const canais = Object.keys(PORTAIS).filter((c) => acesso(o.empresa, c, o.env)); if (!canais.length) return null;
  const agora = o.agora || (() => Date.now()), dia = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }), dorme = (ms) => new Promise((r) => setTimeout(r, o.pausa == null ? ms : o.pausa));
  const base = 'vendas_historico?empresa=eq.' + encodeURIComponent(o.empresa), arq = path.join(o.CACHE_DIR, '_mirakl-extrato.json'), R$ = (v) => (v < 0 ? '− ' : '') + 'R$ ' + Math.abs(v).toFixed(2).replace('.', ',');

  /* os pedidos do extrato que não estão entre as vendas lidas: procurados pelo número, sem o corte de data nem o canal. O lançamento é mais novo que a venda (Codex #2259), e a venda pode
     ter entrado em outro canal → Map número → { canal, dia } */
  async function procurar(numeros) {
    const achou = new Map(), l = numeros.filter((k) => /^[\w.-]{1,60}$/.test(k));
    for (let i = 0; i < l.length; i += 80) {
      const r = await o.supaReq(o.empresa, 'GET', base + '&numero_loja=in.(' + l.slice(i, i + 80).map(encodeURIComponent).join(',') + ')&select=numero_loja,canal,data_venda&limit=1000', null);
      let x = null; try { x = r && r.ok ? JSON.parse(r.body || 'null') : null; } catch (e) { x = null; } if (!Array.isArray(x)) throw new Error('não li o histórico (' + ((r && r.status) || 'sem resposta') + ')');
      for (const v of x) achou.set(txt(v.numero_loja), { canal: v.canal || null, dia: txt(v.data_venda).slice(0, 10) || null });
    }
    return achou;
  }
  async function historico(canal) {
    const out = [];
    for (let pg = 0; ; pg++) {
      if (pg >= 50) throw new Error('linhas demais no histórico');
      const r = await o.supaReq(o.empresa, 'GET', base + '&canal=eq.' + canal + '&data_venda=gte.' + dia(agora() - VOLTA_DIAS * 86400000) + '&select=' + CAMPOS + '&order=id.asc&limit=1000&offset=' + pg * 1000, null);
      let l = null; try { l = r && r.ok ? JSON.parse(r.body || 'null') : null; } catch (e) { l = null; }
      if (!Array.isArray(l)) throw new Error('não li o histórico (' + ((r && r.status) || 'sem resposta') + ')');
      out.push(...l); if (l.length < 1000) return out;
    }
  }
  /* a comissão cobrada nas linhas da venda → [{ antes, depois }] das que mudam. Até 3 centavos por linha é o mesmo valor (o arredondamento da conta dos 18% em
     lib/checkout/etiqueta-frete-bling): sem essa folga, as duas peças trocariam o centavo toda noite */
  function novas(ls, comissao) {
    const partes = repartir(comissao, ls);
    if (ls.every((l, i) => num(l.comissao) != null && Math.abs(num(l.comissao) - partes[i]) <= 0.03 && ['real', 'estimado'].includes(l.comissao_fonte))) return [];
    return ls.map((l, i) => {
      const d = { comissao: partes[i], comissao_fonte: 'real' }, cus = num(l.custo), fre = num(l.frete_vendedor), imp = num(l.imposto) || 0;
      /* a margem só nasce com o frete da loja sabido (a etiqueta); a que já existia acompanha a comissão nova */
      d.margem = cus != null && (l.margem != null || (fre != null && l.frete_fonte === 'estimado' && imp > 0)) ? cent((num(l.valor_produto) || 0) - cus - partes[i] - (fre || 0) - imp) : null;
      return { antes: l, depois: d };
    }).filter((m) => ['comissao', 'comissao_fonte', 'margem'].some((k) => (k === 'comissao_fonte' ? m.antes[k] : num(m.antes[k])) !== m.depois[k]));
  }

  async function umPortal(canal) {
    const P = PORTAIS[canal], a = acesso(o.empresa, canal, o.env); if (a.falta) throw new Error(P.nome + ': ' + a.falta);
    const desde = dia(agora() - VOLTA_DIAS * 86400000); let linhas;
    try { linhas = await lerExtrato({ fetch: o.fetch || require('node-fetch'), base: a.base, chave: a.chave, desde: desde + 'T00:00:00Z', pausa: o.pausa }); } catch (e) { throw new Error(P.nome + ': ' + ((e && e.message) || e)); }
    const s = somar(linhas), vendas = new Map(), n = { conferidas: 0, fora: 0, incompleta: 0, outro_valor: 0, estorno: 0, estornada: 0, duplicada: 0, frete: 0, falta: 0 }, mudam = [];
    for (const l of await historico(canal)) { const k = txt(l.numero_loja); if (!k) continue; if (!vendas.has(k)) vendas.set(k, []); vendas.get(k).push(l); }
    for (const [k, ls] of vendas) {
      const e = s.pedidos[k], prod = cent(ls.reduce((t, l) => t + (num(l.valor_produto) || 0), 0)), nota = cent(ls.reduce((t, l) => t + (num(l.valor_nota) || 0), 0)), folga = 0.02 * ls.length;
      const nao = (qual) => { n[qual]++; if (e) e.situacao = qual; };
      if (e && (e.incompleto || (e.avulso && !(e.estorno > 0)))) { nao('incompleta'); continue; } if (!e || !(e.comissao > 0)) { nao('fora'); continue; } if (new Set(ls.map((l) => txt(l.numero_pedido))).size > 1) { nao('duplicada'); continue; }
      if (Math.abs(e.venda - prod) > folga || e.comissao >= e.venda + e.frete) { nao('outro_valor'); continue; }
      if (e.estorno || e.comissao_devolvida) { const ficou = e.estorno > 0 ? ficouComEla(e, folga) : null; if (ficou == null) { nao('estorno'); continue; } nao('estornada'); e.ficou = ficou; mudam.push(...novas(ls, ficou)); continue; }
      e.situacao = 'conferida'; n.conferidas++; if (Math.abs(e.frete - (nota - prod)) > folga) n.frete++; mudam.push(...novas(ls, e.comissao));
    }
    /* o que está no extrato e não no histórico. A que foi toda estornada (cancelada) não faz falta no dashboard; a que ficou de pé, paga ou a receber, faz */
    const achados = await procurar(Object.keys(s.pedidos).filter((k) => !vendas.has(k)));
    for (const [k, p] of Object.entries(s.pedidos)) if (achados.has(k)) { p.situacao = 'achada'; p.no_dashboard = achados.get(k); } else if (!vendas.has(k)) { const ficou = cent(p.venda + p.frete - p.estorno); p.situacao = ficou > 0.01 ? 'falta_no_dashboard' : 'estornada_fora_do_dashboard'; if (ficou > 0.01) n.falta++; }
    const T = Object.values(s.pedidos).reduce((t, p) => { for (const k of DO_PEDIDO) t[k] = cent(t[k] + p[k]); return t; }, Object.fromEntries(DO_PEDIDO.map((k) => [k, 0])));
    const texto = P.nome + ': ' + Object.keys(s.pedidos).length + ' pedido(s) no extrato' + (n.falta ? ' (' + n.falta + ' fora do dashboard)' : '') + ' · vendas ' + R$(T.venda) + ' · frete repassado ' + R$(T.frete) + ' · comissão ' + R$(T.comissao) + (s.mensalidade ? ' · mensalidade ' + R$(s.mensalidade) : '') + (T.taxas ? ' · outras taxas ' + R$(T.taxas) : '') + (T.avulso ? ' · cobrado à parte ' + R$(T.avulso) : '')
      + (T.estorno ? ' · estornos ' + R$(T.estorno) + ' (comissão devolvida ' + R$(T.comissao_devolvida) + ')' : '') + ' · já pago ' + R$(s.pago || s.linhas_pagas) + (s.pago && Math.abs(s.pago - s.linhas_pagas) > 0.05 ? ' (as linhas pagas somam ' + R$(s.linhas_pagas) + ')' : '') + ' · a receber ' + R$(s.a_receber)
      + ' · ' + n.conferidas + ' de ' + vendas.size + ' venda(s) do histórico conferida(s)' + (n.fora ? ' · ' + n.fora + ' ainda fora do extrato' : '') + (n.estornada ? ' · ' + n.estornada + ' estornada(s) ao cliente: o prejuízo entrou na venda' : '') + (n.estorno ? ' · ' + n.estorno + ' com estorno que não fecha (não mudou)' : '') + (n.incompleta ? ' · ' + n.incompleta + ' com linha sem valor ou de tipo novo no extrato (não mudou)' : '') + (n.outro_valor ? ' · ' + n.outro_valor + ' com outro valor no extrato (não mudou)' : '')
      + (n.duplicada ? ' · ' + n.duplicada + ' com dois pedidos no Bling (não mudou)' : '') + (n.frete ? ' · ' + n.frete + ' com o frete repassado diferente do da nota' : '') + (s.sem_valor ? ' · ' + s.sem_valor + ' linha(s) sem valor' : '') + (Object.keys(s.outros).length ? ' · outros: ' + Object.entries(s.outros).map(([t, v]) => t + ' ' + R$(v)).join(', ') : '');
    return { texto, mudam, extrato: s };
  }

  async function rodar() {
    if (_rodando.has(o.empresa)) return 'PULADO: já está rodando nesta empresa';
    _rodando.add(o.empresa); try { return await _rodar(); } finally { _rodando.delete(o.empresa); }
  }
  async function _rodar() {
    const textos = [], portais = {}; let gravou = 0, falhas = 0;
    for (const canal of canais) {
      const { texto, mudam, extrato } = await umPortal(canal); textos.push(texto); portais[canal] = extrato; if (!mudam.length) continue;
      const em = new Date(agora()).toISOString(); (o.guardarAntes || ((t) => fs.appendFileSync(path.join(o.CACHE_DIR, '_mirakl-extrato-antes.jsonl'), t)))(mudam.map((m) => JSON.stringify({ em, empresa: o.empresa, antes: m.antes, depois: m.depois })).join('\n') + '\n');
      for (const m of mudam) { const r = await o.supaReq(o.empresa, 'PATCH', base + '&id=eq.' + encodeURIComponent(m.antes.id), m.depois); let l = null; try { l = r && r.ok ? JSON.parse(r.body || 'null') : null; } catch (e) { l = null; } if (Array.isArray(l)) gravou += l.length; else falhas++; await dorme(60); }
    }
    const texto = textos.join(' | ') + (gravou ? ' · ' + gravou + ' linha(s) acertada(s)' : ''); if (falhas) throw new Error(falhas + ' linha(s) não gravada(s) — ' + texto);
    /* a que saiu do extrato pela idade continua na lista; só sai a que ele voltou a dar sem estorno, porque aí a venda foi regravada com a comissão pura */
    const deEstorno = Object.assign({}, (guardado() || {}).estornadas);
    for (const [canal, s] of Object.entries(portais)) for (const [k, p] of Object.entries(s.pedidos)) if (p.situacao === 'estornada') deEstorno[k] = { portal: PORTAIS[canal].nome, estorno: p.estorno, ficou: p.ficou }; else if (p.situacao === 'conferida') delete deEstorno[k];
    gravarAtomico(arq, JSON.stringify({ regra: REGRA, em: new Date(agora()).toISOString(), completo: true, resumo: texto, portais, estornadas: deEstorno }));
    return texto;
  }
  const jaRodou = () => { const j = o.readJson(arq, null); return !!j && j.regra === REGRA && j.completo === true; };
  const guardado = () => { const j = o.readJson(arq, null); return j && j.portais ? j : null; };
  return { empresa: o.empresa, rodar, jaRodou, guardado };
}

const guardado = (empresa) => { const p = _pecas.get(empresa); return p ? { ligado: true, extrato: p.guardado() } : { ligado: false, extrato: null }; };
/* as vendas que estão no histórico com o estorno dentro da `comissao`. Nunca lança: sem o extrato, nenhuma */
const estornadas = (empresa) => new Map(Object.entries((guardado(empresa).extrato || {}).estornadas || {}));
function registrar(peca) { if (peca) _pecas.set(peca.empresa, peca); return peca; }
/* uma empresa depois da outra, como rotina de fundo: sai sozinha na 1ª vez que o serviço sobe com a chave; daí em diante, a madrugada */
const depoisDoDeploy = () => require('./rotinas-do-deploy').cada({ rotina: 'extrato da Leroy', servico: 'mirakl', rotulo: 'extrato da Leroy', pecas: _pecas.values() });
module.exports = { acesso, lerExtrato, somar, valorDe, daEmpresa, registrar, guardado, estornadas, depoisDoDeploy, PORTAIS, TIPOS, REGRA, _limpar: () => _pecas.clear() };
