'use strict';
/* ═══ AS VENDAS DA SHOPEE QUE FORAM DESFEITAS, PERGUNTADAS À SHOPEE (31/12/2026, peça única, as três empresas) ═══

   O caso: a venda devolvida (o comprador recebeu o dinheiro de volta) segue no histórico como venda cheia, com lucro. Medido na AMBTotal contra o Jodda, no ano: mais de
   cem vendas que ele dá como canceladas ainda somavam faturamento e lucro no dashboard. A varredura da madrugada só tira a venda que a Shopee lista como CANCELLED, e a
   devolvida não é CANCELLED. O dono: "Dashboard faz sair no dia então" (31/12) e, antes, "Tem.q ser no centavo, real, com prova e conferência" (30/12).

   Este arquivo é a PROVA: pergunta à Shopee o repasse (escrow) de cada venda do histórico e guarda as que mexeram no dinheiro, com os números que ela respondeu. NÃO MUDA
   NENHUM NÚMERO do dashboard: é o que permite conferir venda por venda antes de tirar qualquer uma da conta.

   COMO
   · as vendas saem do histórico (só o número e o dia); o repasse vem em lote de 50 pelo serviço que tem o login da Shopee (`escrow-lote`): nada vai ao Bling;
   · SUSPEITA é a venda sem repasse, com devolução descontada nele (`seller_return_refund`), com repasse zerado ou negativo, ou cuja conta não fecha no centavo. Só pra essas a
     situação do pedido é perguntada (`margem-pedidos`, de 20 em 20);
   · a primeira rodada lê VOLTA_DIAS (o ano todo) e continua de onde parou; daí em diante, toda madrugada relê os últimos JANELA_DIAS, que é quando a devolução acontece.

   O QUE FICA GUARDADO (`_shopee_vendas_desfeitas.json`, no disco da empresa): de cada suspeita, o dia, a situação do pedido e os NÚMEROS do repasse que não são zero. Nenhum texto
   da resposta é guardado (o repasse traz o nome de usuário do comprador), fora a situação do pedido e o motivo do ajuste.
   A venda que não deu pra ler não vira "normal": fica pra próxima, e a rodada diz que não terminou. E a que a Shopee respondeu sem dizer nada dela (nem o repasse nem a situação)
   não é "sem repasse": é SEM RESPOSTA, dita assim. Toda guardada cujo pedido ainda não terminou (sem situação, ou nem concluído nem cancelado) é perguntada de novo a cada rodada,
   mesmo fora dos 75 dias, até TENTATIVAS vezes (Codex #2673).

     classificar(ficha) → 'cancelada' | 'desfeita' (devolveu tudo) | 'parcial' (devolveu uma parte) | 'sem_repasse' | 'sem_resposta' (a Shopee não disse nada dela) | 'nao_fecha'
     criar({ empresa, CACHE_DIR, readJson, supaReq, pedirAoSync, coletarDevolucoes? }) → { empresa, conferir, rodar, jaRodou }
     paraTela({ CACHE_DIR, readJson }) → o que está guardado, com a devolução de cada venda (lib/shopee-devolucoes) ao lado
     registrar(peca) + depoisDoDeploy(): a primeira rodada sai sozinha minutos depois do deploy */
const path = require('path');
const { gravarAtomico } = require('./escrita-atomica');
const { contasDoEscrow } = require('./shopee-escrow');

const ARQ = '_shopee_vendas_desfeitas.json', REGRA = 1, VOLTA_DIAS = 400, JANELA_DIAS = 75, LOTE = 50, LOTE_SITUACAO = 20, SEGUIDAS = 3, MINUTOS = 25, PRAZO_MS = 120000;
const DIA = /^\d{4}-\d{2}-\d{2}$/, SN = /^\d{6}[A-Z0-9]{6,14}$/i, CANCELADA = /^cancelled$/i, TERMINOU = /^(completed|cancelled)$/i, TENTATIVAS = 30;   /* (IN_CANCEL é pedido de cancelamento, não é cancelada) */
const cent = (v) => Math.round(v * 100) / 100 || 0, num = (v) => (v == null || v === '' || !isFinite(Number(v)) ? null : Number(v));
const mais = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10), objeto = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const arquivo = (dir) => path.join(String(dir), ARQ);

/* os números do repasse que não são zero. Só o que a Shopee manda como NÚMERO (um nome de usuário só de dígitos vem como texto) e nunca o campo que identifica alguém */
const DE_ALGUEM = /user|name|phone|address|_id$|_sn$/i;
function numerosDe(oi) {
  const out = {}, bota = (k, v) => { if (typeof v === 'number' && isFinite(v) && v !== 0 && !DE_ALGUEM.test(k)) out[k] = v; };
  for (const [k, v] of Object.entries(objeto(oi) ? oi : {})) { if (objeto(v)) { if (!DE_ALGUEM.test(k)) for (const [k2, v2] of Object.entries(v)) bota(k + '.' + k2, v2); } else bota(k, v); }
  const aj = Array.isArray(oi && oi.order_adjustment) ? oi.order_adjustment.filter(objeto).map((a) => ({ valor: num(a.amount), motivo: String(a.adjustment_reason || '').slice(0, 80) || null })) : [];
  if (aj.length) out.ajustes = aj;
  return out;
}

/* o repasse de uma venda → as contas dela; `devolvido`: quanto a Shopee tirou do repasse por devolução (positivo); `sobra`: o que falta pra conta fechar, já com a devolução dentro */
function lerRepasse(oi) {
  const c = contasDoEscrow({ response: { order_income: oi } }); if (!c) return null;
  const devolvido = cent(Math.abs(num(oi.seller_return_refund) || 0));
  return { produtos: cent(c.produtos), tarifa: c.tarifa, frete: cent(c.frete_liquido_vendedor), ads: cent(c.ads_escrow), recebido: cent(c.escrow), devolvido, sobra: cent(c.sobra - devolvido) };
}
const mexeu = (r) => !r || r.devolvido > 0 || r.recebido <= 0 || Math.abs(r.sobra) > 0.02;

function classificar(f) {
  if (CANCELADA.test(String((f && f.situacao) || ''))) return 'cancelada';
  const r = f && f.repasse; if (!r) return f && f.situacao ? 'sem_repasse' : 'sem_resposta';
  if (r.devolvido > 0) return r.produtos > 0 && r.devolvido >= r.produtos - 0.02 ? 'desfeita' : 'parcial';
  return 'nao_fecha';
}
const DIZ = { cancelada: 'cancelada(s)', desfeita: 'devolvida(s) inteira(s)', parcial: 'devolvida(s) em parte', sem_repasse: 'sem repasse', sem_resposta: 'sem resposta da Shopee', nao_fecha: 'com a conta que não fecha' };
const contar = (vendas) => { const n = {}; for (const f of Object.values(vendas)) { const k = classificar(f); n[k] = (n[k] || 0) + 1; } return n; };
const textoDe = (n) => Object.keys(DIZ).filter((k) => n[k]).map((k) => n[k] + ' ' + DIZ[k]).join(' · ') || 'nenhuma desfeita';

/* o arquivo guardado; o que não existe, não se lê ou é de outra regra = começo: tudo aqui se pergunta de novo à Shopee */
function guardado(o) {
  const v = o.readJson(arquivo(o.CACHE_DIR), null);
  return objeto(v) && v.regra === REGRA && objeto(v.vendas) ? v : { regra: REGRA, inteira: false, proximo: null, desde: null, em: null, vendas: {} };
}

const _rodando = new Set(), _pecas = new Map();
function criar(o) {
  for (const n of ['empresa', 'CACHE_DIR', 'readJson', 'supaReq', 'pedirAoSync']) if (!o || !o[n]) throw new Error('shopee-vendas-desfeitas: falta ' + n);
  const agora = o.agora || (() => Date.now()), hojeSP = () => new Date(agora()).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }), dorme = (ms) => new Promise((r) => setTimeout(r, o.pausa == null ? ms : o.pausa));
  const base = 'vendas_historico?empresa=eq.' + encodeURIComponent(o.empresa) + '&canal=eq.shopee&select=id,numero_loja,data_venda&order=id.asc&limit=1000';

  /* as vendas da Shopee do período → [{ sn, dia }], da mais velha pra mais nova, cada uma uma vez */
  async function vendasDe(de, ate) {
    const m = new Map();
    for (let pg = 0; ; pg++) {
      if (pg >= 100) throw new Error('mais de 100 mil linhas no período');
      const r = await o.supaReq(o.empresa, 'GET', base + '&data_venda=gte.' + de + '&data_venda=lte.' + ate + '&offset=' + pg * 1000, null);
      let l = null; try { l = r && r.ok ? JSON.parse(r.body || 'null') : null; } catch (e) { l = null; }
      if (!Array.isArray(l)) throw new Error('não li o histórico (' + ((r && r.status) || 'sem resposta') + ')');
      for (const x of l) { const sn = String(x.numero_loja || '').trim(), dia = String(x.data_venda || '').slice(0, 10); if (SN.test(sn) && DIA.test(dia) && !(m.has(sn) && m.get(sn) <= dia)) m.set(sn, dia); }
      if (l.length < 1000) break;
    }
    return [...m].map(([sn, dia]) => ({ sn, dia })).sort((a, b) => a.dia.localeCompare(b.dia) || a.sn.localeCompare(b.sn));
  }
  const comPrazo = (p) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('a Shopee não respondeu a tempo')), PRAZO_MS); })]).finally(() => clearTimeout(t)); };

  /* → Map(sn → order_income); LANÇA quando o serviço não respondeu a lista (≠ da venda que não veio nela) */
  async function repasses(sns) {
    const r = await comPrazo(o.pedirAoSync('escrow-lote', { sns: sns.join(',') })), l = r && r.ok && r.dados && r.dados.resposta && r.dados.resposta.response;
    if (!Array.isArray(l)) throw new Error('a Shopee não respondeu os repasses (' + ((r && (r.erro || r.status)) || 'sem resposta') + ')');
    const m = new Map(); for (const x of l) { const d = (x && x.escrow_detail) || x; if (d && d.order_sn && objeto(d.order_income)) m.set(String(d.order_sn), d.order_income); }
    return m;
  }
  /* → Map(sn → { situacao, oi }) */
  async function situacoes(sns) {
    const r = await comPrazo(o.pedirAoSync('margem-pedidos', { order_sns: sns.join(',') })), l = r && r.ok && r.dados && r.dados.pedidos;
    if (!Array.isArray(l)) throw new Error('a Shopee não respondeu a situação dos pedidos (' + ((r && (r.erro || r.status)) || 'sem resposta') + ')');
    return new Map(l.filter((x) => x && x.order_sn).map((x) => [String(x.order_sn), { situacao: x.order_status || null, oi: objeto(x.escrow) ? x.escrow : null }]));
  }

  async function conferir(q) {
    if (_rodando.has(o.empresa)) return { ocupado: true };
    _rodando.add(o.empresa);
    try { return await _conferir(q || {}); } finally { _rodando.delete(o.empresa); }
  }
  async function _conferir(q) {
    const G = guardado(o), hoje = hojeSP(), fim = Date.now() + (q.minutos || MINUTOS) * 60000, primeira = !G.inteira;
    const de = primeira ? (DIA.test(String(G.proximo || '')) ? G.proximo : mais(hoje, -VOLTA_DIAS)) : mais(hoje, -JANELA_DIAS); if (!G.desde) G.desde = de;
    /* as guardadas que ficaram em aberto fora deste período voltam na frente */
    const abertas = Object.entries(G.vendas).filter(([, f]) => f.dia < de && !TERMINOU.test(String(f.situacao || '')) && (f.tentativas || 0) < TENTATIVAS).map(([sn, f]) => ({ sn, dia: f.dia })).sort((a, b) => a.dia.localeCompare(b.dia));
    const vendas = abertas.concat(await vendasDe(de, hoje)), res = { de, ate: hoje, primeira, vendas: vendas.length, reperguntadas: abertas.length, conferidas: 0, suspeitas: 0, parou: null };
    const guardar = () => gravarAtomico(arquivo(o.CACHE_DIR), JSON.stringify(Object.assign(G, { em: new Date(agora()).toISOString() })));
    let seguidas = 0, buraco = false;   /* buraco: ficou venda pra trás, então a marca de onde continuar não anda mais */
    for (let i = 0; i < vendas.length; i += LOTE) {
      if (Date.now() > fim) { res.parou = 'o tempo desta rodada acabou'; break; }
      const l = vendas.slice(i, i + LOTE);
      try {
        const reps = await repasses(l.map((v) => v.sn)), suspeitas = [];
        for (const v of l) { const oi = reps.get(v.sn), r = oi ? lerRepasse(oi) : null; if (mexeu(r)) suspeitas.push(Object.assign({ oi, r }, v)); else delete G.vendas[v.sn]; }
        for (let j = 0; j < suspeitas.length; j += LOTE_SITUACAO) {
          const s = suspeitas.slice(j, j + LOTE_SITUACAO), sit = await situacoes(s.map((v) => v.sn));
          for (const v of s) {
            const x = sit.get(v.sn) || {}, oi = v.oi || x.oi, r = v.r || (oi ? lerRepasse(oi) : null);
            if (!mexeu(r) && !CANCELADA.test(String(x.situacao || ''))) { delete G.vendas[v.sn]; continue; }   /* o lote não trouxe, a pergunta de uma em uma trouxe, e está normal */
            const antes = G.vendas[v.sn] || {}, f = { dia: v.dia, situacao: x.situacao || antes.situacao || null, repasse: r, numeros: numerosDe(oi), lido_em: new Date(agora()).toISOString() };
            if (!TERMINOU.test(String(f.situacao || ''))) f.tentativas = (antes.tentativas || 0) + 1;
            G.vendas[v.sn] = f; res.suspeitas++;
          }
        }
        res.conferidas += l.length; seguidas = 0;
        if (primeira && !buraco && l[l.length - 1].dia >= de) G.proximo = l[l.length - 1].dia;
      } catch (e) { buraco = true; res.erro = String((e && e.message) || e).slice(0, 160); if (++seguidas >= SEGUIDAS) { res.parou = res.erro; break; } }
      if (i / LOTE % 10 === 9) guardar();
      await dorme(400);
    }
    if (!res.parou && buraco) res.parou = res.erro;
    if (!res.parou) { if (primeira) { G.inteira = true; G.proximo = null; } G.ok_em = new Date(agora()).toISOString(); }
    guardar(); res.guardadas = contar(G.vendas);
    return res;
  }

  /* a rodada inteira (a da madrugada e a de depois do deploy) → o texto da etapa */
  async function rodar() {
    /* na primeira, as devoluções guardadas também voltam mais no tempo (a coleta de cada noite lê 45 dias); se não vier, a prova do repasse não depende dela */
    if (!guardado(o).inteira && typeof o.coletarDevolucoes === 'function') { try { await o.coletarDevolucoes(180); } catch (e) { console.error('[vendas desfeitas da Shopee] ' + o.empresa + ': as devoluções antigas não vieram:', e && e.message); } }
    const r = await conferir(); if (r.ocupado) return 'PULADO: já está rodando nesta empresa';
    return (r.parou ? 'PARCIAL: ' : '') + r.conferidas + ' de ' + r.vendas + ' venda(s) da Shopee conferida(s) desde ' + r.de.split('-').reverse().join('/') + ' · guardadas: ' + textoDe(r.guardadas) +
      (r.reperguntadas ? ' · ' + r.reperguntadas + ' antiga(s) em aberto perguntada(s) de novo' : '') + (r.parou ? ' · parei: ' + r.parou : '');
  }
  const jaRodou = () => { try { return guardado(o).inteira === true; } catch (e) { return false; } };
  return { empresa: o.empresa, conferir, rodar, jaRodou };
}

/* pra conferir venda por venda: o que está guardado, da mais nova pra mais velha, com as devoluções daquele pedido (as da coleta de toda noite) */
function paraTela(o) {
  const G = guardado(o), dev = new Map(), D = o.readJson(path.join(String(o.CACHE_DIR), '_shopee_devolucoes.json'), null);
  for (const d of Object.values((D && D.devolucoes) || {})) if (d && d.order_sn) dev.set(String(d.order_sn), (dev.get(String(d.order_sn)) || []).concat({ situacao: d.status || null, valor: num(d.refund_amount), parcial: !!d.devolucao_parcial, ajustado: !!d.reembolso_ajustado, aberta_em: Number(d.criado_em) || null, pecas: (d.itens || []).map((i) => ({ sku: i.sku, qtd: i.qtd, devolvido: i.devolvido })) }));
  const vendas = Object.entries(G.vendas).map(([sn, f]) => Object.assign({ pedido: sn, tipo: classificar(f) }, f, { devolucoes: dev.get(sn) || [] })).sort((a, b) => b.dia.localeCompare(a.dia) || a.pedido.localeCompare(b.pedido));
  return { ok: true, em: G.em, terminou_em: G.ok_em || null, inteira: G.inteira === true, desde: G.desde, continua_de: G.proximo, resumo: contar(G.vendas), vendas,
    leia: 'As vendas da Shopee em que o repasse mexeu, como a Shopee respondeu. É só a prova: nenhuma saiu do dashboard por causa desta lista. `repasse.devolvido` é o que ela tirou por devolução; `repasse.recebido`, o que ficou pra loja; `sobra` diferente de zero = a conta não fecha.' + (vendas.some((v) => v.tipo === 'sem_resposta') ? ' `sem_resposta` = a Shopee não disse nada daquela venda: não dá pra afirmar nada dela, e o sistema pergunta de novo.' : '') + (G.inteira ? '' : ' AINDA NÃO TERMINOU de ler o ano: a lista está incompleta.') };
}

function registrar(peca) { _pecas.set(peca.empresa, peca); return peca; }
const depoisDoDeploy = () => require('./checkout/rotinas-do-deploy').cada({ rotina: 'vendas desfeitas da Shopee', servico: 'shopee-desfeitas', rotulo: 'vendas desfeitas da Shopee', pecas: _pecas.values() });
module.exports = { criar, classificar, lerRepasse, numerosDe, paraTela, registrar, depoisDoDeploy, arquivo, REGRA, _limpar: () => _pecas.clear() };
