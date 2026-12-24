'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   OS TRÊS COMANDOS NO MERCADO PAGO — o relatório de Liberações (24/12/2026). ESCRITA, autorizada pelo dono.

   O dono (24/12), depois de a sonda (lib/mp-relatorios-sonda) mostrar que a conta da AMBTotal nunca teve o relatório de Liberações
   configurado nem gerado: "pq vc nao puxa e cruza sempre c mercado pago? Nao rola ficar baixando tabela nao" e, perguntado se podia
   construir os três comandos de escrita (criar a configuração, gerar 01/10 a 23/12 e ligar a geração diária): "faz então".
   E: "isso tudo q vc faz é lib multiempresa certo?" — é: a empresa entra pelo token dela (MP_ACCESS_TOKEN_<EMPRESA>).

   O QUE CADA UM FAZ (documentação do Mercado Pago, "Relatórios › Liberações › API", conferida em 24/12/2026):
     · configurar — POST /v1/account/release_report/config   cria a configuração (as colunas, o fuso, a frequência diária)
     · gerar      — POST /v1/account/release_report          manda gerar o relatório de um período (fica pronto depois: 202)
     · agendar    — POST /v1/account/release_report/schedule liga a geração automática (a frequência é a da configuração)
   Nenhum mexe em dinheiro, preço, anúncio ou venda: o efeito é aparecerem arquivos de relatório na conta (e o agendamento ligado).

   O QUE NÃO FAZ (não foi autorizado — cada tipo de escrita é autorizado à parte): mudar uma configuração que já existe (PUT),
   desligar o agendamento (DELETE), e qualquer coisa no relatório de Dinheiro em conta. A lista de caminhos é FECHADA (`COMANDOS`).

   COMO: em dois tempos. `previa()` não envia nada: confere o estado por GET, mostra o método, o caminho e o corpo EXATOS e
   devolve um código de confirmação (do corpo + empresa + dia). `executar()` só envia com esse código — quem não viu a prévia de
   hoje, daquele corpo, não executa. E recusa o que não precisa: configuração que já existe, agendamento já ligado, período que já
   tem relatório. Um comando por vez por empresa. Token nunca sai; as colunas pedidas não têm dado de pagador (sem cartão, sem conta
   bancária, sem METADATA nem SALE_DETAIL).
   ───────────────────────────────────────────────────────────────────────────── */

const crypto = require('crypto');
const { comPrazo } = require('./checkout/com-prazo');
const SONDA = require('./mp-relatorios-sonda');

const MP = 'https://api.mercadopago.com';
const BASE = '/v1/account/release_report';
const COMANDOS = { configurar: BASE + '/config', gerar: BASE, agendar: BASE + '/schedule' };   /* todos POST; nada além disto */
const PRAZO_MS = 25000;
const MAX_DIAS = 92;                /* o maior período de um relatório pedido por aqui */
const DIA = /^\d{4}-\d{2}-\d{2}$/;
/* um dia que EXISTE no calendário (Codex #1669: `Date.parse('2026-02-29')` não dá NaN — vira 01/03, e o relatório "de fevereiro"
   levaria um dia de março calado) */
const diaExiste = (d) => { if (!DIA.test(d)) return false; const t = new Date(d + 'T00:00:00Z'); return !isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d; };
/* as colunas (glossário do relatório, 24/12/2026): o que foi liberado e descontado, com a venda/envio/pacote pra ligar ao pedido
   e o imposto detalhado (é onde o DIFAL tem que aparecer). Nada do pagador. */
const COLUNAS = ['DATE', 'SOURCE_ID', 'EXTERNAL_REFERENCE', 'RECORD_TYPE', 'DESCRIPTION', 'NET_CREDIT_AMOUNT', 'NET_DEBIT_AMOUNT',
  'GROSS_AMOUNT', 'MP_FEE_AMOUNT', 'FINANCING_FEE_AMOUNT', 'SHIPPING_FEE_AMOUNT', 'TAXES_AMOUNT', 'COUPON_AMOUNT', 'TAX_DETAIL',
  'TAXES_DISAGGREGATED', 'ORDER_ID', 'SHIPPING_ID', 'PACK_ID', 'SHIPMENT_MODE', 'TRANSACTION_DATE', 'PAYMENT_METHOD_TYPE', 'OPERATION_TAGS'];

/* a frequência diária. A documentação só dá exemplo do mensal (`value` = o dia do mês) e não diz o `value` do diário.
   MEDIDO na conta da AMBTotal em 24/12/2026: `value: 0` (posto pelo Codex no #1669, lendo a referência) foi RECUSADO pelo
   Mercado Pago — 400 "Invalid frequency", nada mudou na conta. O padrão volta a ser `value: 1`. A outra forma, sem o `value`
   (é como a configuração do relatório de Dinheiro em conta dessa mesma conta aparece: diário, sem valor), fica à mão pela rota
   (`&frequencia=sem-valor`) — lista FECHADA de duas, as duas aparecem inteiras na prévia, e o código de confirmação é do corpo. */
const FREQUENCIAS = { 'valor-1': { hour: 0, type: 'daily', value: 1 }, 'sem-valor': { hour: 0, type: 'daily' } };
const FREQUENCIA_PADRAO = 'valor-1';

const _rodando = new Set();
const hojeSP = () => new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
const somaDias = (dia, n) => new Date(Date.parse(dia + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);

/* o corpo de cada comando — o que vai no POST, e só isso */
function corpoDe(comando, o) {
  const x = o || {};
  if (comando === 'configurar') {
    const emp = String(x.empresa || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!emp) return { erro: 'falta a empresa' };
    const qual = x.frequencia == null || x.frequencia === '' ? FREQUENCIA_PADRAO : String(x.frequencia);
    if (!Object.prototype.hasOwnProperty.call(FREQUENCIAS, qual)) return { erro: 'frequencia desconhecida — as que existem: ' + Object.keys(FREQUENCIAS).join(', ') };
    return { corpo: { file_name_prefix: 'liberacoes-' + emp, include_withdrawal_at_end: false, execute_after_withdrawal: false,
      display_timezone: 'GMT-03', frequency: Object.assign({}, FREQUENCIAS[qual]), columns: COLUNAS.map((key) => ({ key })) } };
  }
  if (comando === 'gerar') {
    const de = String(x.de || ''), ate = String(x.ate || '');
    if (!diaExiste(de) || !diaExiste(ate)) return { erro: 'informe de= e ate= no formato AAAA-MM-DD, com dias que existem no calendário' };
    if (de > ate) return { erro: '`de` tem que ser antes de `ate`' };
    if (ate >= (x.hoje || hojeSP())) return { erro: '`ate` tem que ser até ontem (o dia de hoje ainda não fechou)' };
    const dias = Math.round((Date.parse(ate + 'T00:00:00Z') - Date.parse(de + 'T00:00:00Z')) / 86400000) + 1;
    if (dias > MAX_DIAS) return { erro: 'período de ' + dias + ' dias — o máximo por aqui é ' + MAX_DIAS };
    /* o dia é o de Brasília (GMT-03): das 03:00Z do primeiro às 02:59:59Z do dia seguinte ao último */
    return { corpo: { begin_date: de + 'T03:00:00Z', end_date: somaDias(ate, 1) + 'T02:59:59Z' } };
  }
  if (comando === 'agendar') return { corpo: null };
  return { erro: 'comando desconhecido — os que existem: ' + Object.keys(COMANDOS).join(', ') };
}
function codigoDe(empresa, comando, corpo, dia) {
  return crypto.createHash('sha256').update([String(empresa), comando, JSON.stringify(corpo), dia].join('|')).digest('hex').slice(0, 10);
}

/* um pedido ao Mercado Pago. Devolve { http, json } ou { http, erro } — nunca o corpo cru de um erro, nunca o token.
   2xx com corpo que não é JSON vem com `json: null`: quem decide por ele confere a FORMA (ver `conferir`). */
async function pedir(o, metodo, caminho, corpo) {
  const r = await comPrazo(PRAZO_MS, async (sinal) => {
    const ac = new AbortController();
    if (sinal) { if (sinal.aborted) ac.abort(); else sinal.addEventListener('abort', () => ac.abort(), { once: true }); }
    const op = { method: metodo, headers: { Authorization: 'Bearer ' + o.token, Accept: 'application/json' }, signal: ac.signal };
    if (corpo != null) { op.headers['Content-Type'] = 'application/json'; op.body = JSON.stringify(corpo); }
    const resp = await o.fetch(MP + caminho, op);
    const c = await SONDA.corpoAteOTeto(resp, SONDA.MAX_JSON, () => { try { ac.abort(); } catch (e) { /* já soltou */ } });
    return { http: resp.status, buf: c.buf || null, grande: c.grande === true };
  }, () => ({ http: null, erro: 'sem resposta no prazo' })).catch((e) => ({ http: null, erro: 'não respondeu (' + String((e && e.message) || e).slice(0, 100) + ')' }));
  if (r.erro) return { http: r.http, erro: SONDA.semSegredo(r.erro) };
  if (r.grande) return { http: r.http, erro: 'resposta grande demais' };
  let j = null; try { j = JSON.parse(r.buf.toString('utf8')); } catch (e) { /* sem JSON */ }
  if (!(r.http >= 200 && r.http < 300)) {
    const m = j && (j.message || j.error);
    return { http: r.http, erro: (m != null && typeof m !== 'object') ? SONDA.semSegredo(m).slice(0, 300) : 'o Mercado Pago recusou (HTTP ' + r.http + ')' };
  }
  return { http: r.http, json: j };
}

/* o estado por GET, e o que ele diz do comando: { pode, motivo?, estado } — "não sei" (o GET falhou) não deixa enviar */
async function conferir(o, comando, corpo) {
  const cfg = await pedir(o, 'GET', BASE + '/config');
  const semConfig = cfg.http === 404;
  /* (Codex #1669) "não sei" não envia: o GET falhou, ou respondeu 200 sem ser uma configuração (corpo que não é JSON, lista,
     null) — sem o objeto não se sabe o estado da conta */
  const ilegivel = !semConfig && (cfg.erro || !cfg.json || typeof cfg.json !== 'object' || Array.isArray(cfg.json));
  if (ilegivel) return { pode: false, motivo: 'não deu pra ler a configuração atual: ' + (cfg.erro || 'a resposta não veio como configuração') };
  const estado = { configuracao: semConfig ? 'não existe' : SONDA.configSemSegredo(cfg.json) };
  if (comando === 'configurar') {
    if (!semConfig) return { pode: false, estado, motivo: 'a configuração do relatório de Liberações JÁ EXISTE nesta conta — este comando só cria; mudar uma configuração existente não foi autorizado' };
    return { pode: true, estado };
  }
  if (semConfig) return { pode: false, estado, motivo: 'a conta ainda não tem a configuração do relatório de Liberações — rode antes o comando `configurar`' };
  if (comando === 'agendar') {
    if (cfg.json.scheduled === true) return { pode: false, estado, motivo: 'a geração automática JÁ ESTÁ LIGADA — nada a fazer' };
    if (cfg.json.scheduled !== false) return { pode: false, estado, motivo: 'a configuração não diz se a geração automática está ligada ou desligada — sem saber, não envio' };
    return { pode: true, estado };
  }
  const l = await pedir(o, 'GET', BASE + '/list');
  if (l.erro || !Array.isArray(l.json)) return { pode: false, estado, motivo: 'não deu pra ler a lista de relatórios: ' + (l.erro || 'a resposta não é uma lista') };
  const mesmo = l.json.find((r) => r && typeof r === 'object' && String(r.begin_date || '').slice(0, 19) === corpo.begin_date.slice(0, 19) && String(r.end_date || '').slice(0, 19) === corpo.end_date.slice(0, 19) && r.status !== 'deleted');
  estado.relatorios_na_conta = l.json.length;
  if (mesmo) return { pode: false, estado, motivo: 'JÁ EXISTE um relatório deste período na conta (' + String(mesmo.file_name || mesmo.id || 'sem nome').slice(0, 120) + ', ' + String(mesmo.status || 'sem status').slice(0, 30) + ') — não gero outro igual' };
  return { pode: true, estado };
}

function base(o, comando) {
  const x = o || {};
  if (!x.token || typeof x.fetch !== 'function') return { fim: { ok: false, erro: 'sem o token do Mercado Pago desta empresa' } };
  if (!Object.prototype.hasOwnProperty.call(COMANDOS, comando)) return { fim: { ok: false, erro: corpoDe(comando).erro } };
  const c = corpoDe(comando, x);
  if (c.erro) return { fim: { ok: false, comando, erro: c.erro } };
  const dia = x.hoje || hojeSP();
  return { corpo: c.corpo, dia, codigo: codigoDe(x.empresa, comando, c.corpo, dia), pedido: { metodo: 'POST', caminho: COMANDOS[comando], corpo: c.corpo } };
}

/** NÃO ENVIA NADA além de GET: o que o comando faria, se pode, e o código pra confirmar. */
async function previa(o, comando) {
  const b = base(o, comando);
  if (b.fim) return b.fim;
  const c = await conferir(o, comando, b.corpo);
  const r = { ok: true, comando, previa: true, enviado: false, vou_enviar: b.pedido, estado_agora: c.estado || null, pode: c.pode };
  if (c.pode) { r.confirmar = b.codigo; r.leia = 'NADA foi enviado. Pra executar, repita o mesmo pedido com &confirmar=' + b.codigo + ' (vale só hoje e só pra este corpo).'; }
  else { r.motivo = c.motivo; r.leia = 'NADA foi enviado, e este comando não seria enviado agora: ' + c.motivo; }
  return r;
}

/** ENVIA o POST — só com o código da prévia de hoje, e só se o estado ainda deixa. */
async function executar(o, comando, confirmar) {
  const b = base(o, comando);
  if (b.fim) return b.fim;
  if (String(confirmar || '') !== b.codigo) return { ok: false, comando, enviado: false, erro: 'código de confirmação errado ou vencido — peça a prévia de novo (sem &confirmar) e use o código que ela der' };
  const chave = String(o.empresa);
  if (_rodando.has(chave)) return { ok: false, comando, enviado: false, erro: 'já há um comando do Mercado Pago em andamento nesta empresa — espere a resposta dele' };
  _rodando.add(chave);
  try {
    const c = await conferir(o, comando, b.corpo);
    if (!c.pode) return { ok: false, comando, enviado: false, erro: c.motivo, estado_agora: c.estado || null };
    const r = await pedir(o, 'POST', COMANDOS[comando], b.corpo);
    const fim = { ok: !r.erro, comando, enviado: true, enviei: b.pedido, http: r.http };
    if (r.erro) { fim.erro = r.erro; fim.leia = r.http == null ? 'O pedido FOI enviado e ficou sem resposta: pode ter valido ou não. Peça a prévia de novo — ela mostra o estado da conta — antes de repetir.' : 'O Mercado Pago recusou; nada mudou na conta.' + (comando === 'configurar' && /frequency/i.test(r.erro) ? ' A frequência enviada não foi aceita: peça a prévia com &frequencia=' + Object.keys(FREQUENCIAS).filter((k) => k !== (o.frequencia || FREQUENCIA_PADRAO)).join(' ou ') + '.' : ''); return fim; }
    fim.resposta = comando === 'configurar' ? SONDA.configSemSegredo(r.json) : (r.json && typeof r.json === 'object' && !Array.isArray(r.json) ? (SONDA.listaResumida([r.json]).os_mais_novos[0] || {}) : null);
    fim.leia = comando === 'gerar' ? 'Pedido aceito: o Mercado Pago gera o relatório em segundo plano (minutos). Veja quando ficar pronto em ?sonda=mp&arquivo=1.'
      : comando === 'agendar' ? 'Geração automática ligada: o Mercado Pago passa a gerar o relatório na frequência da configuração.'
        : 'Configuração criada. Agora dá pra gerar um período (comando gerar) e ligar a geração diária (comando agendar).';
    return fim;
  } finally { _rodando.delete(chave); }
}

module.exports = { previa, executar, corpoDe, codigoDe, COMANDOS, COLUNAS, MAX_DIAS, FREQUENCIAS, FREQUENCIA_PADRAO };
