'use strict';
/* ═══ AS VENDAS DA SHOPEE QUE FORAM DESFEITAS, PERGUNTADAS À SHOPEE (31/12/2026, peça única, as três empresas) ═══

   O caso: a venda devolvida (o comprador recebeu o dinheiro de volta) seguia no histórico como venda cheia, com lucro. Medido na AMBTotal contra o Jodda, no ano: mais de
   cem vendas que ele dá como canceladas ainda somavam faturamento e lucro no dashboard. A varredura da madrugada só tira a venda que a Shopee lista como CANCELLED, e a
   devolvida não é CANCELLED. O dono: "Dashboard faz sair no dia então" (31/12) e, antes, "Tem.q ser no centavo, real, com prova e conferência" (30/12).

   1º A PROVA (#2673): pergunta à Shopee o repasse (escrow) de cada venda do histórico e guarda as que mexeram no dinheiro, com os números que ela respondeu.
   2º A CONTA (este passo): a devolvida inteira e a cancelada SAEM do dashboard no dia da venda, e o que elas custaram de verdade entra nas despesas, uma vez só.

   A PROVA
   · as vendas saem do histórico (só o número e o dia); o repasse vem em lote de 50 pelo serviço que tem o login da Shopee (`escrow-lote`): nada vai ao Bling;
   · a situação do pedido e quem entregou vêm pra TODAS, também em lote de 50 (get_order_detail). Na AMBTotal, 42 vendas que o Jodda dá como
     canceladas têm o repasse normal e nenhum débito na carteira: só a situação diz o que houve com elas. Se é cancelada, aquele repasse é o que ela TERIA pago;
   · SUSPEITA é a venda sem repasse, com devolução descontada nele (`seller_return_refund`), com repasse zerado ou negativo, cuja conta não fecha no centavo, com débito de devolução
     na carteira, com devolução aberta, ou com o pedido cancelado, em devolução ou sem resposta. A que o lote do repasse não trouxe é perguntada de novo (`margem-pedidos`);
   · a primeira rodada lê VOLTA_DIAS (o ano todo) e continua de onde parou; daí em diante, toda madrugada relê os últimos JANELA_DIAS, que é quando a devolução acontece.

   COMO A SHOPEE RESPONDE UMA DEVOLUÇÃO (lido no dado real em 31/12, 117 vendas de uma empresa). Devolveu tudo: os produtos do repasse vêm ZERADOS (`order_discounted_price` 0),
   `seller_return_refund` traz o valor que voltou, e o repasse é zero ou NEGATIVO: o frete da ida, o da volta (`reverse_shipping_fee`) e a taxa que ela não devolveu. Devolveu uma parte:
   os produtos vêm já só com o que ficou, e sobra repasse. O número que vale é o repasse (`recebido`): é o dinheiro que a loja viu, ou que perdeu, naquela venda.

   DEVOLVIDA DEPOIS DE PAGA: aí o repasse fica como era, e a Shopee tira o dinheiro da CARTEIRA (ADJUSTMENT_FOR_RR…). O que a loja viu é o repasse menos esse débito (`estorno`, da
   carteira que a madrugada já guarda): sem sobrar nada, voltou tudo; sobrando, foi uma parte (ou a Shopee pagou a diferença), e a venda fica. Nas duas formas a prova é dinheiro, não
   a etiqueta. Com o repasse já refeito pela devolução, o débito da carteira é o mesmo dinheiro e não conta de novo. A carteira só existe guardada a partir de meados de 2026: antes
   disso, a devolvida depois de paga não tem prova aqui e fica na conta.
   COM DEVOLUÇÃO E PAGA ASSIM MESMO (`recebida`): a Shopee devolveu ao comprador e não tirou nada da loja. É venda: o dinheiro entrou. Só se diz isso com a carteira guardada desde
   ANTES da devolução; senão é `sem_carteira`: o débito pode ter existido e não estar aqui (31/12: as 18 da Girassol que pareciam recebidas eram todas de antes de 26/06, o começo da
   carteira guardada, e das 27 de depois nenhuma foi). Ela fica na conta, dita assim. Por isso a carteira e as devoluções voltam o ano todo (lib/shopee-devolucoes › coletarAno).
   COMPENSADA: às vezes a Shopee devolve ao comprador e paga a loja por outro lançamento da carteira (`compensou`), mais ou menos o que o repasse seria. Esse dinheiro entra na conta da
   venda que saiu; e se ele cobre pelo menos metade do que voltou, é porque o produto se perdeu: o custo dele entra junto.

   A CONTA
   · `desfeita` (devolveu tudo) e `cancelada`, com o pedido terminado: as linhas dela no histórico ganham o rótulo da empresa com "~devolvida" ou "~cancelada" no fim. Toda leitura do
     histórico filtra pela empresa, então a venda some do faturamento, do lucro, dos pedidos e das listas de uma vez — e a linha continua no banco, inteira, pro DRE e pra voltar atrás.
     A marca de cancelada (a mesma da varredura) impede o backfill de trazê-la de volta;
   · o que ela CUSTOU (o repasse negativo + o motoboy da Entrega Direta, que a loja pagou) entra nas despesas da Shopee no dia da VENDA, e os débitos dela na carteira deixam de
     contar: senão a devolução de uma venda já paga sairia duas vezes, na venda que sumiu e no estorno (lib/checkout/shopee-empresa › resumoShopee, que lê `naConta` daqui);
   · `parcial` não mexe em nada: a venda e os débitos dela ficam como estavam. A que voltou a valer (a devolução desfeita) volta pro histórico sozinha;
   · o DRE continua com a venda no mês dela (`devolvidas=dentro`): lá a devolução desconta no mês da NF de devolução (o dono, 31/12), que é um passo próprio.
   NÃO ENTRA AINDA: o produto que não voltou (ou voltou com defeito) sem a Shopee ter pago por ele.

   O QUE FICA GUARDADO (`_shopee_vendas_desfeitas.json`, no disco da empresa): de cada suspeita, o dia, a situação do pedido e os NÚMEROS do repasse que não são zero. Nenhum texto
   da resposta é guardado (o repasse traz o nome de usuário do comprador), fora a situação do pedido, o nome da entrega e o motivo do ajuste.
   A venda que não deu pra ler não vira "normal": fica pra próxima, e a rodada diz que não terminou. E a que a Shopee respondeu sem dizer nada dela (nem o repasse nem a situação)
   não é "sem repasse": é SEM RESPOSTA, dita assim. Toda guardada é perguntada de novo a cada rodada, mesmo fora dos 75 dias; a que não termina (sem situação, ou nem concluída nem
   cancelada), até TENTATIVAS vezes (Codex #2673 e #2676).

     classificar(ficha) → 'cancelada' | 'desfeita' (devolveu tudo) | 'parcial' (devolveu uma parte) | 'recebida' (teve devolução e a loja recebeu) | 'sem_carteira' (teve devolução, e a carteira guardada começa depois dela) | 'em_andamento' (devolução ou cancelamento aberto) | 'sem_repasse' | 'sem_resposta' (a Shopee não disse nada dela) | 'nao_fecha'
     criar({ empresa, CACHE_DIR, readJson, supaReq, pedirAoSync, coletarAno?, marcas?, motoboy? }) → { empresa, conferir, aplicar, rodar, jaRodou }
       marcas: { marcar(numeros, texto), desmarcar(numeros), limparCache() } de lib/checkout/cancelados-empresa. Sem elas, só a prova: nada sai da conta
     naConta({ CACHE_DIR, readJson }, de?, ate?) → { vendas: [{ pedido, dia, tipo, valor, custo, compensou }] vendidas no período, pedidos: Map(pedido → custo) todas } das que JÁ saíram do histórico
     empresasDe(empresa) → a empresa e os dois rótulos; filtroDe(lista) e comDevolvidas(empresa) → o filtro do banco (`empresa=`…); situacaoDaLinha(empresa, linha.empresa) → 'Devolvida na Shopee' | 'Cancelado na Shopee' | null
     paraTela({ CACHE_DIR, readJson }) → o que está guardado, com a devolução e os lançamentos da carteira de cada venda ao lado
     registrar(peca) + depoisDoDeploy(): a primeira rodada sai sozinha minutos depois do deploy */
const fs = require('fs'), path = require('path');
const { gravarAtomico } = require('./escrita-atomica');
const { contasDoEscrow } = require('./shopee-escrow');
const { TIPO_DEVOLUCAO } = require('./shopee-devolucoes');

const ARQ = '_shopee_vendas_desfeitas.json', REGRA = 3, VOLTA_DIAS = 400, JANELA_DIAS = 75, LOTE = 50, LOTE_UM_A_UM = 20, SEGUIDAS = 3, MINUTOS = 25, PRAZO_MS = 120000;
const DIA = /^\d{4}-\d{2}-\d{2}$/, SN = /^\d{6}[A-Z0-9]{6,14}$/i, CANCELADA = /^cancelled$/i, TERMINOU = /^(completed|cancelled)$/i, ANDANDO = /^(to_return|in_cancel)$/i, TENTATIVAS = 30;   /* (IN_CANCEL é pedido de cancelamento, não é cancelada) */
const cent = (v) => Math.round(v * 100) / 100 || 0, num = (v) => (v == null || v === '' || !isFinite(Number(v)) ? null : Number(v));
const mais = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10), objeto = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
/* (só estas três linhas dizem como a venda que saiu fica no banco) */
const arquivo = (dir) => path.join(String(dir), ARQ);
const ROTULO = { desfeita: '~devolvida', cancelada: '~cancelada' }, TEXTO = { desfeita: 'Devolvida na Shopee', cancelada: 'Cancelado na Shopee' }, ENTREGA_DA_LOJA = /entrega (direta|local)/i;
const empresasDe = (empresa) => [String(empresa)].concat(Object.values(ROTULO).map((r) => empresa + r));
const filtroDe = (empresas) => (empresas.length > 1 ? 'in.(' + empresas.map(encodeURIComponent).join(',') + ')' : 'eq.' + encodeURIComponent(empresas[0]));
const comDevolvidas = (empresa) => filtroDe([String(empresa), empresa + ROTULO.desfeita]);
const rotuloDe = (empresa, naLinha) => Object.values(ROTULO).find((r) => String(naLinha) === empresa + r) || null, tipoDoRotulo = (rot) => Object.keys(ROTULO).find((t) => ROTULO[t] === rot) || null;

/* os números do repasse que não são zero. Só o que a Shopee manda como NÚMERO (um nome de usuário só de dígitos vem como texto) e nunca o campo que identifica alguém */
const DE_ALGUEM = /user|name|phone|address|_id$|_sn$/i;
function numerosDe(oi) {
  const out = {}, bota = (k, v) => { if (typeof v === 'number' && isFinite(v) && v !== 0 && !DE_ALGUEM.test(k)) out[k] = v; };
  for (const [k, v] of Object.entries(objeto(oi) ? oi : {})) { if (objeto(v)) { if (!DE_ALGUEM.test(k)) for (const [k2, v2] of Object.entries(v)) bota(k + '.' + k2, v2); } else bota(k, v); }
  const aj = Array.isArray(oi && oi.order_adjustment) ? oi.order_adjustment.filter(objeto).map((a) => ({ valor: num(a.amount), motivo: String(a.adjustment_reason || '').slice(0, 80) || null })) : [];
  if (aj.length) out.ajustes = aj;
  return out;
}

/* o repasse de uma venda → as contas dela; `produtos`: o que ficou com o comprador (a devolvida inteira vem zerada); `devolvido`: o valor que voltou; `recebido`: o dinheiro da loja;
   `sobra`: o que falta pra conta fechar. Na devolução entra o frete da volta, e o da ida nem sempre foi cobrado: vale a leitura que fecha */
function lerRepasse(oi) {
  const c = contasDoEscrow({ response: { order_income: oi } }); if (!c) return null;
  const devolvido = cent(Math.abs(num(oi.seller_return_refund) || 0)), volta = Math.abs(num(oi.reverse_shipping_fee) || 0);
  const sobra = !devolvido ? cent(c.sobra) : [cent(c.sobra - volta), cent(c.sobra - volta - c.final_shipping_fee)].sort((a, b) => Math.abs(a) - Math.abs(b))[0];
  return { produtos: cent(c.produtos), tarifa: c.tarifa, frete: cent(c.frete_liquido_vendedor), ads: cent(c.ads_escrow), recebido: cent(c.escrow), devolvido, sobra };
}
const mexeu = (r) => !r || r.devolvido > 0 || r.recebido <= 0 || Math.abs(r.sobra) > 0.02;
/* o que ficou pra loja: o repasse, menos o que a Shopee tirou da carteira depois de pagar. Na cancelada o repasse é o que ela TERIA pago: vale o que passou pela carteira e, sem
   nada lá, só o que a Shopee cobrou */
function ficou(f) {
  const r = (f.repasse && f.repasse.recebido) || 0;
  return CANCELADA.test(String(f.situacao || '')) ? cent(f.carteira != null ? f.carteira : Math.min(0, r)) : cent(r - (f.estorno || 0));
}
/* do que a madrugada já guarda: quanto a carteira debitou por devolução de cada pedido (`estorno`), quanto creditou fora do repasse (`credito`, e `creditoDev`, o que já está abatido
   no estorno), quanto passou por ela ao todo (`passou`), desde quando ela está guardada (`desde`), e os pedidos com devolução que não foi cancelada (`pediu` → a mais antiga) */
const RENDA = /^(ESCROW_VERIFIED_ADD|ORDER_INCOME)/i;
function doDisco(o) {
  /* arquivo que existe e não se lê não é "nenhum débito": sem ele, a devolvida depois de paga pareceria venda boa e voltaria pra conta */
  const abrir = (nome) => { const arq = path.join(String(o.CACHE_DIR), nome), v = o.readJson(arq, null); if (!objeto(v) && fs.existsSync(arq)) throw new Error('não li ' + nome); return v; };
  const D = abrir('_shopee_devolucoes.json'), C = abrir('_shopee_carteira.json'), txt = (v) => String(v == null ? '' : v).trim();
  const devs = Object.values((D && D.devolucoes) || {}).filter(objeto), doNumero = new Map(devs.filter((d) => txt(d.return_sn)).map((d) => [txt(d.return_sn), txt(d.order_sn)])), pedidoDe = (x) => txt(x.order_sn) || doNumero.get(txt(x.refund_sn)) || '', estorno = new Map(), passou = new Map(), credito = new Map(), creditoDev = new Map(), pediu = new Map(), desde = Date.parse((C && C.ok_desde) || ''), soma = (m, p, v) => m.set(p, cent((m.get(p) || 0) + v));
  for (const x of Object.values((C && C.transacoes) || {})) { const p = objeto(x) && pedidoDe(x), v = p && num(x.valor); if (!v) continue; const dev = TIPO_DEVOLUCAO.test(String(x.tipo || '').toUpperCase()); soma(passou, p, v); if (dev) soma(estorno, p, -v); if (v > 0 && !RENDA.test(String(x.tipo || ''))) soma(dev ? creditoDev : credito, p, v); }
  for (const d of devs) { const p = txt(d.order_sn), q = Number(d.criado_em) || 0; if (p && !/^cancelled$/i.test(txt(d.status))) pediu.set(p, pediu.has(p) ? Math.min(pediu.get(p), q) : q); }
  return { devs, transacoes: Object.values((C && C.transacoes) || {}).filter(objeto), pedidoDe, estorno, passou, credito, creditoDev, pediu, desde: isFinite(desde) ? desde / 1000 : null };
}

function classificar(f) {
  if (CANCELADA.test(String((f && f.situacao) || ''))) return 'cancelada';
  const r = f && f.repasse; if (!r) return f && f.situacao ? 'sem_repasse' : 'sem_resposta';
  /* devolveu tudo: nada ficou com o comprador E a Shopee não deixou dinheiro pra loja. Sem os produtos e com dinheiro, não dá pra dizer o que foi: fica na conta */
  if (r.devolvido > 0) return r.produtos > 0 ? 'parcial' : r.recebido <= 0 ? 'desfeita' : 'nao_fecha';
  if (f.estorno > 0) return ficou(f) <= 0 ? 'desfeita' : 'parcial';
  if (r.recebido <= 0 || Math.abs(r.sobra) > 0.02) return 'nao_fecha';
  return ANDANDO.test(String(f.situacao || '')) ? 'em_andamento' : !f.situacao ? 'sem_resposta' : f.pediu ? (f.sem_carteira ? 'sem_carteira' : 'recebida') : 'nao_fecha';
}
const DIZ = { cancelada: 'cancelada(s)', desfeita: 'devolvida(s) inteira(s)', parcial: 'devolvida(s) em parte', recebida: 'com devolução que a loja recebeu assim mesmo', sem_carteira: 'com devolução de antes da carteira guardada', em_andamento: 'com devolução ou cancelamento em andamento', sem_repasse: 'sem repasse', sem_resposta: 'sem resposta da Shopee', nao_fecha: 'com a conta que não fecha' };
/* a Shopee pagou a loja pela devolvida: pagou pelo menos metade do que voltou = o produto se perdeu, e o custo dele é da conta */
const perdido = (f) => (f.compensou > 0 && f.compensou >= ((f.repasse && f.repasse.devolvido) || f.estorno || 0) / 2 ? f.produto || 0 : 0);
/* quanto a venda custou: o motoboy que a loja pagou, menos o que ficou da Shopee (que é negativo quando ela cobrou), menos a compensação, mais o produto que se perdeu */
const custoDe = (f) => cent((f.motoboy || 0) - ficou(f) - (f.compensou || 0) + perdido(f));
const contar = (vendas) => { const n = {}; for (const f of Object.values(vendas)) { const k = classificar(f); n[k] = (n[k] || 0) + 1; } return n; };
const textoDe = (n) => Object.keys(DIZ).filter((k) => n[k]).map((k) => n[k] + ' ' + DIZ[k]).join(' · ') || 'nenhuma desfeita';

/* o arquivo guardado; o que não existe, não se lê ou é de outra regra = começo: tudo aqui se pergunta de novo à Shopee */
function guardado(o) {
  const v = o.readJson(arquivo(o.CACHE_DIR), null);
  if (objeto(v) && v.regra === REGRA && objeto(v.vendas)) return v;
  /* a 2 guardava a venda do mesmo jeito: lê o ano de novo, e enquanto isso o que já saiu continua fora, com o custo dela */
  if (objeto(v) && v.regra === 2 && objeto(v.vendas)) return Object.assign({}, v, { regra: REGRA, inteira: false, proximo: null });
  return { regra: REGRA, inteira: false, proximo: null, desde: null, em: null, vendas: {} };
}

const fatias = (l, n) => { const r = []; for (let i = 0; i < l.length; i += n) r.push(l.slice(i, i + n)); return r; };
const _rodando = new Set(), _pecas = new Map();
function criar(o) {
  for (const n of ['empresa', 'CACHE_DIR', 'readJson', 'supaReq', 'pedirAoSync']) if (!o || !o[n]) throw new Error('shopee-vendas-desfeitas: falta ' + n);
  const agora = o.agora || (() => Date.now()), hojeSP = () => new Date(agora()).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }), dorme = (ms) => new Promise((r) => setTimeout(r, o.pausa == null ? ms : o.pausa));
  /* as que já saíram da conta também são relidas: a devolução pode ser desfeita */
  const linhas = (empresas) => 'vendas_historico?empresa=' + filtroDe(empresas) + '&canal=eq.shopee', base = linhas(empresasDe(o.empresa)) + '&select=id,empresa,numero_loja,data_venda,valor_nota,custo&order=id.asc&limit=1000';

  /* a linha que já saiu da conta, somada na venda dela: o rótulo, o valor das notas e o custo do produto */
  const somarLinha = (m, sn, x) => { const f = rotuloDe(o.empresa, x.empresa), a = m.get(sn) || { valor: 0, produto: 0 }; if (f) m.set(sn, { fora: f, valor: cent(a.valor + (num(x.valor_nota) || 0)), produto: cent(a.produto + (num(x.custo) || 0)) }); };
  /* o mesmo, das vendas ditas: o custo corrigido depois (lib/vendas-ops › reaplicarCusto) tem que chegar na que já passou dos 75 dias (Codex #2682) */
  async function linhasDas(sns) {
    const m = new Map(), saiu = empresasDe(o.empresa).slice(1);
    for (const l of fatias(sns, LOTE)) for (const x of await supa('GET', linhas(saiu) + '&numero_loja=in.(' + l.join(',') + ')&select=empresa,numero_loja,valor_nota,custo&limit=1000')) somarLinha(m, String(x.numero_loja || '').trim(), x);
    return m;
  }
  /* as vendas da Shopee do período → [{ sn, dia, fora, valor, produto }], da mais velha pra mais nova, cada uma uma vez. `fora`: o rótulo da linha no banco, que é quem manda — não o arquivo; `valor` e `produto`: quanto dela saiu do faturamento, e o custo do produto */
  async function vendasDe(de, ate) {
    const m = new Map(), naLinha = new Map();
    for (let pg = 0; ; pg++) {
      if (pg >= 100) throw new Error('mais de 100 mil linhas no período');
      const r = await o.supaReq(o.empresa, 'GET', base + '&data_venda=gte.' + de + '&data_venda=lte.' + ate + '&offset=' + pg * 1000, null);
      let l = null; try { l = r && r.ok ? JSON.parse(r.body || 'null') : null; } catch (e) { l = null; }
      if (!Array.isArray(l)) throw new Error('não li o histórico (' + ((r && r.status) || 'sem resposta') + ')');
      for (const x of l) { const sn = String(x.numero_loja || '').trim(), dia = String(x.data_venda || '').slice(0, 10); if (!SN.test(sn) || !DIA.test(dia)) continue; somarLinha(naLinha, sn, x); if (!(m.has(sn) && m.get(sn) <= dia)) m.set(sn, dia); }
      if (l.length < 1000) break;
    }
    return [...m].map(([sn, dia]) => (Object.assign({ sn, dia, fora: null }, naLinha.get(sn)))).sort((a, b) => a.dia.localeCompare(b.dia) || a.sn.localeCompare(b.sn));
  }
  const comPrazo = (p) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('a Shopee não respondeu a tempo')), PRAZO_MS); })]).finally(() => clearTimeout(t)); };

  /* → Map(sn → order_income); LANÇA quando o serviço não respondeu a lista (≠ da venda que não veio nela) */
  async function repasses(sns) {
    const r = await comPrazo(o.pedirAoSync('escrow-lote', { sns: sns.join(',') })), l = r && r.ok && r.dados && r.dados.resposta && r.dados.resposta.response;
    if (!Array.isArray(l)) throw new Error('a Shopee não respondeu os repasses (' + ((r && (r.erro || r.status)) || 'sem resposta') + ')');
    const m = new Map(); for (const x of l) { const d = (x && x.escrow_detail) || x; if (d && d.order_sn && objeto(d.order_income)) m.set(String(d.order_sn), d.order_income); }
    return m;
  }
  /* → Map(sn → { situacao, entrega }) */
  async function situacoes(sns) {
    const r = await comPrazo(o.pedirAoSync('shopee-raw', { caminho: '/api/v2/order/get_order_detail', q: 'order_sn_list=' + sns.join(',') + '&response_optional_fields=order_status,shipping_carrier' }));
    const l = r && r.ok && r.dados && r.dados.resposta && r.dados.resposta.response && r.dados.resposta.response.order_list;
    if (!Array.isArray(l)) throw new Error('a Shopee não respondeu a situação dos pedidos (' + ((r && (r.erro || r.status)) || 'sem resposta') + ')');
    return new Map(l.filter((x) => x && x.order_sn).map((x) => [String(x.order_sn), { situacao: x.order_status || null, entrega: String(x.shipping_carrier || '').slice(0, 40) || null }]));
  }
  /* o repasse das que o lote não trouxe, uma por uma do lado de lá → Map(sn → order_income) */
  async function repassesUmAUm(sns) {
    const r = await comPrazo(o.pedirAoSync('margem-pedidos', { order_sns: sns.join(',') })), l = r && r.ok && r.dados && r.dados.pedidos;
    if (!Array.isArray(l)) throw new Error('a Shopee não respondeu os repasses que faltavam (' + ((r && (r.erro || r.status)) || 'sem resposta') + ')');
    return new Map(l.filter((x) => x && x.order_sn && objeto(x.escrow)).map((x) => [String(x.order_sn), x.escrow]));
  }

  async function conferir(q) {
    if (_rodando.has(o.empresa)) return { ocupado: true };
    _rodando.add(o.empresa);
    try { return await _conferir(q || {}); } finally { _rodando.delete(o.empresa); }
  }
  async function _conferir(q) {
    const G = guardado(o), hoje = hojeSP(), fim = Date.now() + (q.minutos || MINUTOS) * 60000, disco = doDisco(o);
    /* a carteira agora começa antes do que quando o ano foi lido: pode haver débito de venda que pareceu normal, e o ano é lido de novo */
    if (G.inteira && disco.desde && !(G.carteira_desde != null && disco.desde >= G.carteira_desde - 86400)) { G.inteira = false; G.proximo = null; }
    const primeira = !G.inteira;
    const de = primeira ? (DIA.test(String(G.proximo || '')) ? G.proximo : mais(hoje, -VOLTA_DIAS)) : mais(hoje, -JANELA_DIAS); if (!G.desde) G.desde = de;
    /* as guardadas que já passaram deste período são perguntadas de novo, na frente: a devolução pode ser desfeita, e a carteira pode debitar depois (Codex #2676). São poucas
       centenas por ano. A que a Shopee nunca terminou de responder para em TENTATIVAS; e ninguém é perguntado depois de VOLTA_DIAS */
    const limite = mais(hoje, -VOLTA_DIAS), antigas = Object.entries(G.vendas).filter(([, f]) => f.dia < de && f.dia >= limite && (f.tentativas || 0) < TENTATIVAS).map(([sn, f]) => ({ sn, dia: f.dia, fora: f.fora || null })).sort((a, b) => a.dia.localeCompare(b.dia));
    { const q = await linhasDas(antigas.map((v) => v.sn)); for (const v of antigas) Object.assign(v, q.get(v.sn)); }
    const vendas = antigas.concat(await vendasDe(de, hoje)), res = { de, ate: hoje, primeira, vendas: vendas.length, reperguntadas: antigas.length, conferidas: 0, suspeitas: 0, parou: null };
    const guardar = () => gravarAtomico(arquivo(o.CACHE_DIR), JSON.stringify(Object.assign(G, { em: new Date(agora()).toISOString() })));
    /* a que voltou ao normal sai da lista; a que já tinha saído da conta volta pro histórico antes (aplicar). O `fora` do arquivo conta: a volta que parou no meio (a linha já voltou e
       a marca não saiu) termina na próxima. E a `marcada`, a que ganhou a marca e não chegou a sair: a marca também tem que sair (Codex #2676) */
    const normal = (v) => { const a = G.vendas[v.sn] || {}, fora = v.fora || a.fora; if (fora || a.marcada) G.vendas[v.sn] = Object.assign({ dia: v.dia, voltou: true }, fora ? { fora } : { marcada: a.marcada }); else delete G.vendas[v.sn]; };
    let seguidas = 0, buraco = false;   /* buraco: ficou venda pra trás, então a marca de onde continuar não anda mais */
    for (let i = 0; i < vendas.length; i += LOTE) {
      if (Date.now() > fim) { res.parou = 'o tempo desta rodada acabou'; break; }
      const l = vendas.slice(i, i + LOTE);
      try {
        const sns = l.map((v) => v.sn), reps = await repasses(sns), sit = await situacoes(sns), sem = sns.filter((sn) => !reps.has(sn));
        for (const parte of fatias(sem, LOTE_UM_A_UM)) for (const [sn, oi] of await repassesUmAUm(parte)) reps.set(sn, oi);
        for (const v of l) {
          /* o que não veio desta vez não apaga o que já se provou: o repasse, o débito, o motoboy e a situação de antes continuam valendo (Codex #2676) */
          const x = sit.get(v.sn) || {}, oi = reps.get(v.sn), antes = G.vendas[v.sn] || {}, r = (oi && lerRepasse(oi)) || antes.repasse || null, situacao = x.situacao || antes.situacao || null, pediu = disco.pediu.has(v.sn);
          /* com a devolução já no repasse, o débito da carteira é o mesmo dinheiro */
          const estorno = r && !(r.devolvido > 0) ? (disco.estorno.has(v.sn) ? disco.estorno.get(v.sn) : antes.estorno) || 0 : 0;
          if (!mexeu(r) && !(estorno > 0) && !pediu && situacao && !CANCELADA.test(situacao) && !ANDANDO.test(situacao)) { normal(v); continue; }
          const f = { dia: v.dia, situacao, repasse: r, numeros: oi || !antes.numeros ? numerosDe(oi) : antes.numeros, lido_em: oi || !antes.lido_em ? new Date(agora()).toISOString() : antes.lido_em };
          if (estorno > 0) f.estorno = estorno;
          if (pediu) { f.pediu = true; if (!(disco.desde && disco.pediu.get(v.sn) >= disco.desde)) f.sem_carteira = true; }
          const compensou = CANCELADA.test(String(situacao || '')) ? 0 : cent((disco.credito.get(v.sn) || 0) + (r && r.devolvido > 0 ? disco.creditoDev.get(v.sn) || 0 : 0)) || antes.compensou || 0; if (compensou > 0) f.compensou = compensou;
          if (v.produto != null || antes.produto != null) f.produto = v.produto != null ? v.produto : antes.produto;
          if (CANCELADA.test(String(situacao || '')) && (disco.passou.has(v.sn) || antes.carteira != null)) f.carteira = disco.passou.has(v.sn) ? disco.passou.get(v.sn) : antes.carteira;
          if (x.entrega || antes.entrega) f.entrega = x.entrega || antes.entrega;
          if (v.fora || antes.fora) { f.fora = v.fora || antes.fora; f.saiu = v.valor != null ? v.valor : antes.saiu; } else if (antes.marcada) f.marcada = antes.marcada;
          if (!TERMINOU.test(String(situacao || ''))) f.tentativas = (antes.tentativas || 0) + 1;
          /* a loja pagou o motoboy da que foi entregue e voltou; a cancelada não saiu */
          if (classificar(f) === 'desfeita' && ENTREGA_DA_LOJA.test(f.entrega || '')) { const m = antes.motoboy || num(o.motoboy && o.motoboy()); if (m > 0) f.motoboy = cent(m); }
          G.vendas[v.sn] = f; res.suspeitas++;
        }
        res.conferidas += l.length; seguidas = 0;
        if (primeira && !buraco && l[l.length - 1].dia >= de) G.proximo = l[l.length - 1].dia;
      } catch (e) { buraco = true; res.erro = String((e && e.message) || e).slice(0, 160); if (++seguidas >= SEGUIDAS) { res.parou = res.erro; break; } }
      if (i / LOTE % 10 === 9) guardar();
      await dorme(400);
    }
    if (!res.parou && buraco) res.parou = res.erro;
    if (!res.parou) { if (primeira) { G.inteira = true; G.proximo = null; G.carteira_desde = disco.desde; } G.ok_em = new Date(agora()).toISOString(); }
    guardar(); res.guardadas = contar(G.vendas);
    return res;
  }

  /* ── a conta: o que foi desfeito sai do histórico da empresa, e o que voltou a valer volta ── */
  async function supa(metodo, q, corpo) {
    const r = await o.supaReq(o.empresa, metodo, q, corpo || null); if (!r || !r.ok) { let c = null; try { c = JSON.parse((r && r.body) || 'null'); } catch (e) { c = null; } throw new Error((metodo === 'GET' ? 'não li o histórico (' : 'o histórico não aceitou a mudança (') + ((r && r.status) || 'sem resposta') + (c && c.code ? ' ' + String(c.code).slice(0, 20) : '') + ')'); }
    if (metodo === 'DELETE') return null; let l = null; try { l = JSON.parse(r.body || 'null'); } catch (e) { l = null; } if (!Array.isArray(l)) throw new Error('o histórico respondeu sem a lista'); return l;
  }
  /* as linhas de `sns` que estão em `de` passam pra `para` → Map(sn → { valor, produto }: o valor das notas dela e o custo do produto). A cópia que já estiver lá sai primeiro, e só a das vendas que TÊM linha em `de`: apagar sem ter a outra perderia a venda */
  async function mudar(sns, de, para) {
    const lista = (l) => '&numero_loja=in.(' + l.join(',') + ')', tem = [...new Set((await supa('GET', linhas([de]) + lista(sns) + '&select=numero_loja&limit=1000')).map((x) => String(x.numero_loja)))].filter((s) => sns.includes(s));
    const foi = new Map(); if (!tem.length) return foi;
    await supa('DELETE', linhas([para]) + lista(tem));
    const mudou = await supa('PATCH', linhas([de]) + lista(tem), { empresa: para }); if (!mudou.length) throw new Error('o histórico não mudou nenhuma linha');
    for (const x of mudou) { const k = String(x.numero_loja), a = foi.get(k) || { valor: 0, produto: 0 }; foi.set(k, { valor: cent(a.valor + (num(x.valor_nota) || 0)), produto: cent(a.produto + (num(x.custo) || 0)) }); }
    return foi;
  }
  async function aplicar() {
    if (_rodando.has(o.empresa)) return { ocupado: true };
    _rodando.add(o.empresa); const r = { sairam: 0, voltaram: 0 };
    try {
      const G = guardado(o), guardar = () => gravarAtomico(arquivo(o.CACHE_DIR), JSON.stringify(G)); if (!o.marcas) return r;
      const rotulo = (f) => (f.voltou || !TERMINOU.test(String(f.situacao || '')) ? null : ROTULO[classificar(f)] || null), todas = Object.entries(G.vendas);
      /* só volta quem a Shopee mostrou de outro jeito: a que ela não respondeu desta vez fica onde está */
      const onde = (f) => f.fora || f.marcada, volta = (f) => !!onde(f) && (!!f.voltou || (rotulo(f) !== onde(f) && (!!rotulo(f) || ['parcial', 'recebida', 'sem_carteira', 'nao_fecha'].includes(classificar(f)))));
      /* voltou a valer (ou virou parcial): primeiro as linhas, depois a marca — se cair no meio, a próxima rodada termina */
      for (const rot of Object.values(ROTULO)) for (const sns of fatias(todas.filter(([, f]) => onde(f) === rot && volta(f)).map(([sn]) => sn), LOTE)) {
        await mudar(sns, o.empresa + rot, o.empresa); o.marcas.desmarcar(sns); r.voltaram += sns.length;
        for (const sn of sns) { if (G.vendas[sn].voltou) delete G.vendas[sn]; else for (const k of ['fora', 'marcada', 'saiu', 'produto']) delete G.vendas[sn][k]; } guardar();
      }
      /* saiu: primeiro a marca, pra um backfill no meio não trazer de volta; e antes dela fica escrito que a marca foi posta, pra poder ser tirada se a saída não terminar. Todas,
         toda rodada: a linha que reapareceu sai de novo */
      for (const [tipo, rot] of Object.entries(ROTULO)) for (const sns of fatias(todas.filter(([, f]) => rotulo(f) === rot).map(([sn]) => sn), LOTE)) {
        const semSair = sns.filter((sn) => !onde(G.vendas[sn])); if (semSair.length) { for (const sn of semSair) G.vendas[sn].marcada = rot; guardar(); }
        o.marcas.marcar(sns, TEXTO[tipo]); const foi = await mudar(sns, o.empresa, o.empresa + rot), novas = sns.filter((sn) => G.vendas[sn].fora !== rot || foi.has(sn)); r.sairam += novas.length;
        if (novas.length) { for (const sn of novas) { G.vendas[sn].fora = rot; delete G.vendas[sn].marcada; if (foi.has(sn)) { G.vendas[sn].saiu = foi.get(sn).valor; G.vendas[sn].produto = foi.get(sn).produto; } } guardar(); }
      }
      return r;
    } finally { _rodando.delete(o.empresa); if (r.sairam || r.voltaram) o.marcas.limparCache(); }   /* mesmo parando no meio: o que já mudou muda o número na tela */
  }

  /* a rodada inteira (a da madrugada e a de depois do deploy) → o texto da etapa */
  async function rodar() {
    /* a carteira e as devoluções do ano todo, uma vez (depois ela mesma não faz nada); se não vier, o que falta de prova é dito venda por venda (`sem_carteira`) */
    let ano = null; if (typeof o.coletarAno === 'function') { try { ano = await o.coletarAno(); } catch (e) { console.error('[vendas desfeitas da Shopee] ' + o.empresa + ': a carteira e as devoluções antigas não vieram:', e && e.message); } }
    const doAno = Object.entries(ano || {}).filter(([, x]) => x && !x.pulou).map(([k, x]) => ({ carteira: 'carteira', devolucoes: 'devoluções' })[k] + ' até ' + String(x.desde || '').slice(0, 10).split('-').reverse().join('/') + ' (' + x.novas + ' nova(s))' + (x.parou ? ', parou: ' + x.parou : '')).join(' · ');
    const r = await conferir(); if (r.ocupado) return 'PULADO: já está rodando nesta empresa';
    /* o que já se sabe vale, mesmo que a leitura do ano não tenha acabado */
    const a = await aplicar(); if (a.ocupado) return 'PULADO: já está rodando nesta empresa';
    return (r.parou ? 'PARCIAL: ' : '') + r.conferidas + ' de ' + r.vendas + ' venda(s) da Shopee conferida(s) desde ' + r.de.split('-').reverse().join('/') + ' · guardadas: ' + textoDe(r.guardadas) +
      (r.reperguntadas ? ' · ' + r.reperguntadas + ' mais antiga(s) perguntada(s) de novo' : '') + (a.sairam ? ' · ' + a.sairam + ' saíram do faturamento e do lucro' : '') + (a.voltaram ? ' · ' + a.voltaram + ' voltaram pra conta' : '') + (doAno ? ' · ' + doAno : '') + (r.parou ? ' · parei: ' + r.parou : '');
  }
  const jaRodou = () => { try { return guardado(o).inteira === true; } catch (e) { return false; } };
  return { empresa: o.empresa, conferir, aplicar, rodar, jaRodou };
}

/* as que já saíram do histórico: `vendas` pelo dia da VENDA no período; `pedidos`, todas → quanto custou. `custo` positivo = a loja perdeu */
function naConta(o, de, ate) {
  const vendas = [], pedidos = new Map();
  for (const [sn, f] of Object.entries(guardado(o).vendas)) {
    if (!f.fora || f.voltou) continue; pedidos.set(sn, custoDe(f)); if ((de && f.dia < de) || (ate && f.dia > ate)) continue;
    vendas.push({ pedido: sn, dia: f.dia, tipo: classificar(f), valor: f.saiu != null ? f.saiu : (f.repasse && f.repasse.devolvido) || f.estorno || 0, custo: custoDe(f), compensou: f.compensou || 0 });
  }
  return { vendas, pedidos };
}

/* pra conferir venda por venda: o que está guardado, da mais nova pra mais velha, com as devoluções daquele pedido (as da coleta de toda noite) */
function paraTela(o) {
  const G = guardado(o), dev = new Map(), disco = doDisco(o), car = new Map();
  for (const d of disco.devs) if (d.order_sn) dev.set(String(d.order_sn), (dev.get(String(d.order_sn)) || []).concat({ situacao: d.status || null, valor: num(d.refund_amount), parcial: !!d.devolucao_parcial, ajustado: !!d.reembolso_ajustado, aberta_em: Number(d.criado_em) || null, pecas: (d.itens || []).map((i) => ({ sku: i.sku, qtd: i.qtd, devolvido: i.devolvido })) }));
  /* os lançamentos da carteira daquele pedido: a soma deles tem que dar o que ficou pra loja, quando a carteira já foi lida inteira */
  for (const x of disco.transacoes) { const sn = disco.pedidoDe(x); if (sn && G.vendas[sn]) car.set(sn, (car.get(sn) || []).concat({ tipo: x.tipo || null, valor: num(x.valor), em: Number(x.quando) || null })); }
  const vendas = Object.entries(G.vendas).map(([sn, f]) => { const c = car.get(sn) || []; return Object.assign({ pedido: sn, tipo: classificar(f) }, f, { custo: custoDe(f), devolucoes: dev.get(sn) || [], carteira: c, carteira_soma: c.length ? cent(c.reduce((s, x) => s + (x.valor || 0), 0)) : null }); }).sort((a, b) => b.dia.localeCompare(a.dia) || a.pedido.localeCompare(b.pedido));
  return { ok: true, em: G.em, terminou_em: G.ok_em || null, inteira: G.inteira === true, desde: G.desde, continua_de: G.proximo, resumo: contar(G.vendas), vendas,
    carteira_desde: disco.desde ? new Date(disco.desde * 1000).toISOString() : null,
    leia: 'As vendas da Shopee em que o repasse mexeu, como a Shopee respondeu. `fora` preenchido = ela saiu do faturamento e do lucro, e `custo` (o que a loja perdeu: o repasse negativo e o motoboy) entrou nas despesas da Shopee no dia da venda. `repasse.devolvido` é o valor que voltou pro comprador; `repasse.recebido`, o que ela repassou; `estorno`, o que ela tirou da carteira depois de pagar; `compensou`, o que ela pagou à parte; `produto`, o custo do produto, que só entra no `custo` quando a compensação mostra que ele se perdeu; `carteira_soma`, a soma dos lançamentos dela na carteira.' + (vendas.some((v) => v.tipo === 'sem_carteira') ? ' `sem_carteira` = teve devolução, mas a carteira guardada começa depois dela: o débito pode ter existido, e ela continua contando como venda.' : '') + (vendas.some((v) => v.tipo === 'sem_resposta') ? ' `sem_resposta` = a Shopee não disse nada daquela venda: não dá pra afirmar nada dela, e o sistema pergunta de novo.' : '') + (G.inteira ? '' : ' AINDA NÃO TERMINOU de ler o ano: a lista está incompleta.') };
}

function registrar(peca) { _pecas.set(peca.empresa, peca); return peca; }
const depoisDoDeploy = () => require('./checkout/rotinas-do-deploy').cada({ rotina: 'vendas desfeitas da Shopee', servico: 'shopee-desfeitas', rotulo: 'vendas desfeitas da Shopee', pecas: _pecas.values() });
const situacaoDaLinha = (empresa, naLinha) => TEXTO[tipoDoRotulo(rotuloDe(empresa, naLinha))] || null;
module.exports = { criar, classificar, custoDe, naConta, empresasDe, filtroDe, comDevolvidas, situacaoDaLinha, lerRepasse, numerosDe, paraTela, registrar, depoisDoDeploy, arquivo, REGRA, _limpar: () => _pecas.clear() };
