'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   O EXTRATO DO MERCADO PAGO (24/12/2026) — consulta de leitura do chat de análise e do conector. As três empresas.

   O dono (24/12): "pq vc nao puxa e cruza sempre c mercado pago? Nao rola ficar baixando tabela nao" … "não quero ter buracos de
   lançamentos na nossa operação … preciso ter o valor correto do cálculo na vírgula, no centavo" e, com o 1º relatório de Liberações
   pronto na AMBTotal (01/10 a 23/12), com um valor alto saindo em mediações: "então checa tudo".

   O QUE É: os relatórios de LIBERAÇÕES do Mercado Pago (o que entrou e saiu do saldo: venda, tarifa, envio, reembolso, mediação,
   saque), que a conta gera sozinha todo dia desde 24/12 (lib/mp-relatorios-comandos — configurar, gerar, agendar). Esta consulta LÊ
   os que já existem — só GET: a lista (`/v1/account/release_report/list`) e o arquivo de cada um, guardado no disco na 1ª vez (o
   relatório pronto não muda). Não gera, não agenda, não configura.

   TRÊS JEITOS DE OLHAR o mesmo período:
     · resumo (padrão)      por DESCRIÇÃO: quantos lançamentos, quanto entrou, quanto saiu, a tarifa e o envio descontados; com
                            `descricao`, também o dia a dia dela.
     · `venda`              os lançamentos de UMA venda (o número da venda, do pacote ou do envio do Mercado Livre).
     · `por_venda`          a lista das vendas (200 por página), cada uma com o que entrou, saiu, a tarifa, o envio e o total por
                            descrição — é a que se cruza com `pedidos_do_periodo`, pedido a pedido.

   O DIA é o da LIBERAÇÃO (a coluna DATE, em Brasília) — não o da venda: o dinheiro de uma venda de novembro pode ser liberado em
   dezembro. Por isso o total de um período não bate, no centavo, com a fatura do ML do mesmo período; o que bate é venda a venda.

   "SEM DADO" NÃO É ZERO: o período pedido que nenhum relatório cobre vem dito (`dias_sem_relatorio`); valor que não dá pra ler é
   contado (`valores_ilegiveis`), não somado como zero; lançamento sem dia legível fica fora dos períodos e é contado.
   O relatório foi configurado SEM coluna de pagador (sem nome, documento, cartão ou conta): não há dado pessoal pra sair daqui.
   O DIFAL não aparece neste relatório (medido: nenhuma linha com imposto) — ele vem na fatura do ML, lançado no cartão.
   ───────────────────────────────────────────────────────────────────────────── */

const fs = require('fs');
const path = require('path');
const { comPrazo } = require('./com-prazo');
const CSV = require('../planilha-csv');
const SONDA = require('../mp-relatorios-sonda');

const MP = 'https://api.mercadopago.com';
const BASE = '/v1/account/release_report';
const PASTA = path.join('agentes-preco', 'mp-liberacoes');
const PRAZO_MS = 25000;
const PRAZO_TOTAL_MS = 60000;               /* a consulta inteira (a lista + os arquivos ainda não baixados): o que não coube fica pra próxima, e é dito */
const MINIMO_PRA_OUTRO_MS = 3000;
const LISTA_VALE_MS = 5 * 60 * 1000;      /* a lista de relatórios não é pedida de novo a cada consulta */
const MAX_ARQUIVOS = 45;                  /* relatórios lidos numa consulta (os que cobrem o período) */
const POR_PAGINA = 200, MAX_LINHAS_DA_VENDA = 80, MAX_DIAS_ABERTOS = 100, MAX_DESCRICOES = 60;
const TZ = 'America/Sao_Paulo';
const NOME_ARQUIVO = /^[A-Za-z0-9._-]{1,200}\.csv$/i;
const PRONTO = ['enabled', 'processed'];  /* o estado do relatório que já dá pra baixar (medido: "enabled"; a documentação: "processed") */
const DINHEIRO = { credito: 'NET_CREDIT_AMOUNT', debito: 'NET_DEBIT_AMOUNT', bruto: 'GROSS_AMOUNT', tarifa: 'MP_FEE_AMOUNT', parcelamento: 'FINANCING_FEE_AMOUNT', envio: 'SHIPPING_FEE_AMOUNT', imposto: 'TAXES_AMOUNT', cupom: 'COUPON_AMOUNT' };
const TEXTO = { tipo: 'RECORD_TYPE', descricao: 'DESCRIPTION', data: 'DATE', venda: 'ORDER_ID', pacote: 'PACK_ID', remessa: 'SHIPPING_ID', modo_envio: 'SHIPMENT_MODE', movimento: 'SOURCE_ID', referencia: 'EXTERNAL_REFERENCE', meio: 'PAYMENT_METHOD_TYPE' };
const NOMES = ['credito', 'debito', 'tarifa', 'parcelamento', 'envio', 'imposto', 'cupom'];   /* o que as somas somam */
const OBRIGATORIAS = ['RECORD_TYPE', 'DESCRIPTION', 'DATE', 'NET_CREDIT_AMOUNT', 'NET_DEBIT_AMOUNT'];
const IDENTIDADE = ['DATE', 'SOURCE_ID', 'DESCRIPTION', 'NET_CREDIT_AMOUNT', 'NET_DEBIT_AMOUNT', 'ORDER_ID', 'PACK_ID', 'SHIPPING_ID', 'EXTERNAL_REFERENCE'];

const SEM_DINHEIRO = new Set(['subtotal', 'available_balance']);   /* a soma de um pedaço, e o saldo antes e depois de um saque: não mexem no saldo. Outro tipo com valor é contado (`outros`) */
const r2 = (c) => Math.round(c) / 100;                       /* centavos → reais */
const diaSP = (iso) => { const t = Date.parse(iso); return Number.isFinite(t) ? new Date(t).toLocaleString('sv-SE', { timeZone: TZ }).slice(0, 10) : null; };
const somaDias = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const identificador = (v) => { const t = String(v == null ? '' : v).trim(); return /^[A-Za-z0-9_-]{1,40}$/.test(t) ? t : null; };

/* um GET ao Mercado Pago: { http, buf } ou { http, erro } — o token nunca sai */
async function pegar(o, caminho, teto, prazo) {
  const r = await comPrazo(prazo > 0 ? Math.min(prazo, PRAZO_MS) : PRAZO_MS, async (sinal) => {
    const ac = new AbortController();
    if (sinal) { if (sinal.aborted) ac.abort(); else sinal.addEventListener('abort', () => ac.abort(), { once: true }); }
    const resp = await o.fetch(MP + caminho, { method: 'GET', headers: { Authorization: 'Bearer ' + o.token, Accept: 'application/json' }, signal: ac.signal });
    const c = await SONDA.corpoAteOTeto(resp, teto, () => { try { ac.abort(); } catch (e) { /* já soltou */ } });
    return { http: resp.status, buf: c.buf || null, grande: c.grande === true };
  }, () => ({ http: null, erro: 'sem resposta no prazo' })).catch((e) => ({ http: null, erro: 'não respondeu (' + String((e && e.message) || e).slice(0, 100) + ')' }));
  if (r.erro) return { http: r.http, erro: SONDA.semSegredo(r.erro) };
  if (r.grande) return { http: r.http, erro: 'a resposta passa de ' + teto + ' bytes' };
  if (!(r.http >= 200 && r.http < 300)) return { http: r.http, erro: 'o Mercado Pago respondeu HTTP ' + r.http };
  return { http: r.http, buf: r.buf };
}

/* a lista dos relatórios PRONTOS: [{ arquivo, de, ate (dias de Brasília), ini, fim (os instantes), gerado }] — guardada uns minutos por empresa. E em `gerando`, os que estão na conta e ainda não dá pra baixar: [{ ini, fim, estado }] */
const _listas = new Map();
async function relatoriosProntos(o) {
  const agora = typeof o.agora === 'function' ? o.agora() : Date.now();
  const chave = String(o.empresa);
  const g = _listas.get(chave);
  if (g && agora - g.ts < LISTA_VALE_MS && agora >= g.ts) return g.v;
  const r = await pegar(o, BASE + '/list', SONDA.MAX_JSON);
  if (r.erro) return { erro: r.erro };
  let j = null; try { j = JSON.parse(r.buf.toString('utf8')); } catch (e) { /* não é JSON */ }
  if (!Array.isArray(j)) return { erro: 'a lista de relatórios não veio como lista' };
  const lista = [], gerando = [];
  for (const x of j) {
    if (x && typeof x === 'object' && !PRONTO.includes(x.status) && x.status !== 'deleted') gerando.push({ ini: Date.parse(x.begin_date), fim: Date.parse(x.end_date), estado: String(x.status || 'sem estado').slice(0, 30) });
    if (!x || typeof x !== 'object' || !NOME_ARQUIVO.test(String(x.file_name || '')) || !PRONTO.includes(x.status)) continue;
    const ini = Date.parse(x.begin_date), fim = Date.parse(x.end_date);
    if (!Number.isFinite(ini) || !Number.isFinite(fim) || fim < ini) continue;
    lista.push({ arquivo: String(x.file_name), de: diaSP(x.begin_date), ate: diaSP(x.end_date), ini, fim, gerado: String(x.generation_date || '') });
  }
  const v = { lista, gerando, na_conta: j.length };
  _listas.set(chave, { ts: agora, v });
  return v;
}

/* as linhas de UM relatório (do disco; da rede na 1ª vez). Devolve { linhas, fora, ilegiveis } ou { erro } */
function linhasDoCsv(buf) {
  let cab = null, idx = null;
  const lido = CSV.ler(buf, { colunas: (l) => {
    cab = l.map((c) => String(c == null ? '' : c).trim());
    idx = {};
    const quero = Object.values(TEXTO).concat(Object.values(DINHEIRO)).filter((c) => cab.includes(c));
    quero.forEach((c, i) => { idx[c] = i; });
    return quero.map((c) => cab.indexOf(c));
  } });
  if (!lido.ok || !cab) return { erro: 'o arquivo não pôde ser lido como CSV' };
  const falta = OBRIGATORIAS.filter((c) => !(c in idx));
  if (falta.length) return { erro: 'o relatório veio sem a(s) coluna(s) ' + falta.join(', ') };
  const cel = (l, col) => (col in idx ? String(l[idx[col]] == null ? '' : l[idx[col]]).trim() : '');
  const linhas = [], saldos = { initial_available_balance: [], total: [] }; let fora = 0, ilegiveis = 0, outros = 0;
  /* (30/12) o saldo do começo e o total que o relatório escreve dele mesmo: é a prova do extrato (lib/financas-mp-api). Em centavos; o que não se lê é null, nunca zero */
  const liquido = (l) => { const c = SONDA.numeroDoCsv(cel(l, DINHEIRO.credito)), d = SONDA.numeroDoCsv(cel(l, DINHEIRO.debito)); if (c == null || d == null) return null; const v = Math.round(c * 100) - Math.round(d * 100); return v === 0 && SONDA.numeroDoCsv(cel(l, DINHEIRO.bruto)) !== 0 ? null : v; };
  for (let k = 1; k < lido.linhas.length; k++) {
    const l = lido.linhas[k];
    const tipo = cel(l, TEXTO.tipo);
    if (tipo !== 'release') {   /* o saldo inicial e a linha de total não são lançamentos */
      fora++; if (saldos[tipo]) saldos[tipo].push(liquido(l)); else if (!SEM_DINHEIRO.has(tipo) && liquido(l) !== 0) outros++;
      continue;
    }
    const x = { dia: diaSP(cel(l, TEXTO.data)), descricao: cel(l, TEXTO.descricao).slice(0, 60) || '(sem descrição)' };
    for (const k2 of ['venda', 'pacote', 'remessa', 'movimento', 'referencia']) x[k2] = identificador(cel(l, TEXTO[k2]));
    x.modo_envio = cel(l, TEXTO.modo_envio).slice(0, 30) || null;
    x.meio = cel(l, TEXTO.meio).slice(0, 30) || null;
    for (const [nome, col] of Object.entries(DINHEIRO)) {
      if (!(col in idx)) continue;
      const n = SONDA.numeroDoCsv(cel(l, col));
      if (n == null) { ilegiveis++; x[nome] = null; } else x[nome] = Math.round(n * 100);
    }
    /* a impressão da linha: o que a faz a MESMA em dois relatórios que se sobrepõem — só o que identifica o movimento (as colunas
       obrigatórias e os números), não as colunas opcionais: um relatório com a tarifa e outro sem são a mesma linha (Codex #1707) */
    x._id = IDENTIDADE.map((c) => cel(l, c)).join('\u0001');
    linhas.push(x);
  }
  const um = (l) => (l.length === 1 ? l[0] : null);
  return { linhas, fora, ilegiveis, inicial: um(saldos.initial_available_balance), total: um(saldos.total), outros };
}
async function linhasDoRelatorio(o, arquivo, prazo) {
  const dir = path.join(o.CACHE_DIR, PASTA);
  const arq = path.join(dir, arquivo);
  let buf = null;
  try { buf = fs.readFileSync(arq); } catch (e) { /* ainda não baixado */ }
  if (!buf) {
    const r = await pegar(o, BASE + '/' + arquivo, SONDA.MAX_ARQUIVO, prazo);
    if (r.erro) return { erro: r.erro };
    const t = linhasDoCsv(r.buf);
    if (t.erro) return t;                       /* arquivo que não se lê não é guardado */
    try { fs.mkdirSync(dir, { recursive: true }); const tmp = arq + '.tmp'; fs.writeFileSync(tmp, r.buf); fs.renameSync(tmp, arq); } catch (e) { /* sem disco: a leitura vale assim mesmo */ }
    return t;
  }
  return linhasDoCsv(buf);
}

/* o dia de Brasília (UTC−3, sem horário de verão) em instantes */
const inicioDoDia = (d) => Date.parse(d + 'T03:00:00Z');
/* (Codex #1707) os dias do período que os relatórios lidos NÃO cobrem POR INTEIRO — pelos instantes, não pelo dia: um relatório
   que acaba às 21h de Brasília não cobre aquele dia. Devolve { sem: [dias sem nada], parciais: [dias cobertos só em parte] } */
function cobertura(usados, per) {
  const ints = usados.map((u) => [u.ini, u.fim]).sort((a, b) => a[0] - b[0]);
  const sem = [], parciais = [];
  for (let d = per.de; d <= per.ate; d = somaDias(d, 1)) {
    /* o dia vai de 03:00:00Z a 02:59:59Z do seguinte — como os relatórios (um acaba em …:59 e o outro começa em …:00: não é buraco) */
    const a = inicioDoDia(d), z = a + 86400000 - 1000;
    let ate = a, tocou = false;
    for (const [i, f] of ints) { if (f < a || i > z) continue; tocou = true; if (i <= ate + 1000 && f > ate) ate = f; }
    if (!tocou) sem.push(d); else if (ate < z) parciais.push(d);
  }
  return { sem, parciais };
}

/* (Codex #1707) uma venda tem lançamentos que só trazem o número do ENVIO (o débito de um frete avulso, por exemplo): liga-os à
   venda pelo que outras linhas dizem (envio → venda/pacote; pacote → venda). Envio ou pacote que aparece com MAIS de uma venda
   não é adivinhado: a linha fica como está. Usa todas as linhas lidas, não só as do período. */
function ligarPelaRemessa(todas) {
  const um = (m, k, v) => { if (!k || !v) return; const s = m.get(k) || new Set(); s.add(v); m.set(k, s); };
  const vendaDaRemessa = new Map(), pacoteDaRemessa = new Map(), vendaDoPacote = new Map();
  const pacoteDaVenda = new Map(), remessaDaVenda = new Map();
  for (const x of todas) { um(vendaDaRemessa, x.remessa, x.venda); um(pacoteDaRemessa, x.remessa, x.pacote); um(vendaDoPacote, x.pacote, x.venda); um(pacoteDaVenda, x.venda, x.pacote); um(remessaDaVenda, x.venda, x.remessa); }
  const unico = (m, k) => { const s = k && m.get(k); return s && s.size === 1 ? Array.from(s)[0] : null; };
  for (const x of todas) {
    /* (Codex #1707) o caminho inverso: o lançamento que só traz a VENDA (um reembolso, por exemplo) entra também na busca pelo
       pacote ou pelo envio dela — desde que a venda tenha um pacote/envio só (com mais de um, não se adivinha). */
    if (x.venda && !x.pacote) { const p = unico(pacoteDaVenda, x.venda); if (p) x.pacote = p; }
    if (x.venda && !x.remessa) { const r = unico(remessaDaVenda, x.venda); if (r) x.remessa = r; }
    if (!x.pacote && x.remessa) { const p = unico(pacoteDaRemessa, x.remessa); if (p) { x.pacote = p; x.ligado = 'envio'; } }
    if (!x.venda) { const v = unico(vendaDaRemessa, x.remessa) || unico(vendaDoPacote, x.pacote); if (v) { x.venda = v; x.ligado = x.ligado || (x.remessa ? 'envio' : 'pacote'); } }
  }
}

/* os lançamentos do período [de, ate] (dia da liberação), sem repetir o que dois relatórios trazem */
async function lancamentos(o, per) {
  const agora = () => (typeof o.agora === 'function' ? o.agora() : Date.now());
  const acaba = agora() + PRAZO_TOTAL_MS;
  const rel = await relatoriosProntos(o);
  if (rel.erro) return { erro: rel.erro };
  const cobrem = rel.lista.filter((r) => r.de && r.ate && r.de <= per.ate && r.ate >= per.de).sort((a, b) => b.gerado.localeCompare(a.gerado));
  const usar = cobrem.slice(0, MAX_ARQUIVOS);
  const porId = new Map();   /* impressão → as linhas iguais do relatório que mais as tem (a mesma linha 2× num arquivo são 2 lançamentos) */
  const usados = [], falharam = [], semColuna = new Set();
  let ilegiveis = 0, semTempo = 0;
  for (const r of usar) {
    /* (Codex #1707) o prazo é da consulta inteira: sem tempo, o que falta não é baixado agora — e é dito */
    const resta = acaba - agora();
    if (resta < MINIMO_PRA_OUTRO_MS) { semTempo++; continue; }
    const t = await linhasDoRelatorio(o, r.arquivo, resta);
    if (t.erro) { falharam.push({ arquivo: r.arquivo, de: r.de, ate: r.ate, erro: t.erro }); continue; }
    usados.push({ arquivo: r.arquivo, de: r.de, ate: r.ate, ini: r.ini, fim: r.fim, lancamentos: t.linhas.length });
    const doArquivo = new Map();
    for (const x of t.linhas) { if (!doArquivo.has(x._id)) doArquivo.set(x._id, []); doArquivo.get(x._id).push(x); }
    for (const [id, grupo] of doArquivo) {
      const ja = porId.get(id);
      if (!ja) { porId.set(id, grupo); continue; }
      /* a mesma linha em dois relatórios: fica o grupo maior, e o que um tem e o outro não (uma coluna opcional) é aproveitado */
      const [fica, outro] = grupo.length > ja.length ? [grupo, ja] : [ja, grupo];
      fica.forEach((x, i) => { const y = outro[i]; if (!y) return; for (const k of Object.keys(y)) if (x[k] === undefined || (x[k] === null && y[k] != null)) x[k] = y[k]; });
      porId.set(id, fica);
    }
    ilegiveis += t.ilegiveis;
  }
  const lidas = [];
  for (const grupo of porId.values()) for (const x of grupo) lidas.push(Object.assign({}, x));
  ligarPelaRemessa(lidas);
  const todas = []; let semDia = 0;
  for (const x of lidas) { if (!x.dia) { semDia++; continue; } if (x.dia >= per.de && x.dia <= per.ate) todas.push(x); }
  /* a coluna que algum lançamento DO PERÍODO ficou sem (o aviso; cada soma sabe das suas) */
  for (const x of todas) for (const n of NOMES) if (x[n] === undefined) semColuna.add(n);
  const cob = cobertura(usados, per);
  return { linhas: todas, usados, falharam, sem: cob.sem, parciais: cob.parciais, semDia, ilegiveis, semColuna: Array.from(semColuna), semTempo, naoLidos: cobrem.length - usar.length, naConta: rel.na_conta };
}

/* (30/12, lib/financas-mp-api) os relatórios que alcançam [de, ate], cada um inteiro e por si, com o saldo que ele escreve: { lista: [{ arquivo, de, ate, ini, fim, linhas, inicial, total,
   outros, ilegiveis (sem o valor), semDia }], falharam } | { erro }. Vêm também os que começam logo depois do último: o saldo do começo deles prova o fim dos outros */
async function inteiros(o, per) {
  const agora = () => (typeof o.agora === 'function' ? o.agora() : Date.now()), acaba = agora() + PRAZO_TOTAL_MS, rel = await relatoriosProntos(o); if (rel.erro) return { erro: rel.erro };
  const novos = (l) => l.sort((a, b) => b.gerado.localeCompare(a.gerado)), valem = rel.lista.filter((r) => r.de && r.ate), doMes = novos(valem.filter((r) => r.de <= per.ate && r.ate >= per.de));
  const ultimo = doMes.reduce((m, r) => (r.ate > m ? r.ate : m), per.ate), provam = novos(valem.filter((r) => !doMes.includes(r) && r.de > per.ate && r.de <= somaDias(ultimo, 1))), lista = []; let falharam = 0;
  for (const r of doMes.concat(provam).slice(0, MAX_ARQUIVOS)) {
    const resta = acaba - agora(), t = resta < MINIMO_PRA_OUTRO_MS ? { erro: 'prazo' } : await linhasDoRelatorio(o, r.arquivo, resta); if (t.erro) { falharam++; continue; }
    lista.push({ arquivo: r.arquivo, de: r.de, ate: r.ate, ini: r.ini, fim: r.fim, linhas: t.linhas, inicial: t.inicial, total: t.total, outros: t.outros, ilegiveis: t.linhas.filter((x) => x.credito === null || x.debito === null).length, semDia: t.linhas.filter((x) => !x.dia).length });
  }
  return { lista, falharam };
}

/* `sem[n]`: quantos lançamentos DESTA soma não têm a coluna n (nenhum relatório que os traz a tinha) — é por soma, não pela
   consulta inteira (Codex #1707): um lançamento de outro dia sem a tarifa não apaga a tarifa conhecida desta venda */
function novoSomador() { const s = { lancamentos: 0, sem: {} }; for (const n of NOMES) s[n] = 0; return s; }
function somar(s, x) { s.lancamentos++; for (const n of NOMES) { if (x[n] === undefined) s.sem[n] = (s.sem[n] || 0) + 1; else if (x[n] != null) s[n] += x[n]; } }
/* a soma em reais. Coluna que algum lançamento DESTA soma não tem: o total dela não existe — sai null, nunca zero */
function emReais(s) {
  const falta = (n) => s.sem[n] > 0;
  const o = { lancamentos: s.lancamentos, entrou: r2(s.credito), saiu: r2(s.debito), tarifa: falta('tarifa') ? null : r2(s.tarifa), envio: falta('envio') ? null : r2(s.envio) };
  for (const n of ['parcelamento', 'imposto', 'cupom']) if (s[n] && !falta(n)) o[n] = r2(s[n]);
  return o;
}
/* a chave de uma venda: o número da venda; sem ele o do pacote, o do envio, e por fim o do movimento */
const chaveDaVenda = (x) => (x.venda ? 'venda:' + x.venda : x.pacote ? 'pacote:' + x.pacote : x.remessa ? 'envio:' + x.remessa : x.movimento ? 'movimento:' + x.movimento : null);

function avisosDe(a, per) {
  const av = [];
  if (a.sem.length) av.push('SEM RELATÓRIO em ' + a.sem.length + ' dia(s) do período (' + a.sem[0] + (a.sem.length > 1 ? ' … ' + a.sem[a.sem.length - 1] : '') + '): desses dias não há dado — não é zero.');
  if (a.parciais.length) av.push('RELATÓRIO INCOMPLETO em ' + a.parciais.length + ' dia(s) (' + a.parciais.slice(0, 6).join(', ') + (a.parciais.length > 6 ? '…' : '') + '): os relatórios lidos cobrem só parte desses dias — os totais deles estão a menos.');
  if (a.semTempo) av.push(a.semTempo + ' relatório(s) do período não foram baixados nesta consulta (o prazo acabou): os dias só deles ficaram de fora — peça de novo, os já baixados não são pedidos outra vez.');
  if (a.semColuna.length) { const nomes = { tarifa: 'tarifa', envio: 'envio', parcelamento: 'parcelamento', imposto: 'imposto', cupom: 'cupom', bruto: 'valor bruto' }; av.push('Há lançamento(s) do período SEM a coluna de ' + a.semColuna.map((n) => nomes[n] || n).join(', ') + ' (o relatório que os traz não a tinha): nas somas que os incluem esse número não existe (vem nulo) — não é zero.'); }
  if (a.falharam.length) av.push(a.falharam.length + ' relatório(s) não puderam ser lidos (' + a.falharam.map((f) => f.arquivo + ': ' + f.erro).join('; ').slice(0, 300) + ') — os dias só deles ficaram de fora.');
  if (a.naoLidos > 0) av.push(a.naoLidos + ' relatório(s) do período não foram lidos (o teto é ' + MAX_ARQUIVOS + ' por consulta): peça um período menor.');
  if (a.ilegiveis) av.push(a.ilegiveis + ' valor(es) dos relatórios não puderam ser lidos como número e ficaram FORA das somas.');
  if (a.semDia) av.push(a.semDia + ' lançamento(s) sem dia legível ficaram fora de qualquer período.');
  if (per.ate >= a.hoje) av.push('O dia de hoje ainda não tem relatório: o Mercado Pago gera o de cada dia na madrugada seguinte.');
  return av;
}

async function consultar(o, inp) {
  inp = inp || {};
  const per = o.validarPeriodo(inp.de, inp.ate, o.hoje);
  const variavel = 'MP_ACCESS_TOKEN_' + String(o.empresa).toUpperCase();
  const token = o.tokenMP != null ? o.tokenMP : process.env[variavel];
  if (!token) return { disponivel: false, motivo: 'esta loja não tem o acesso ao Mercado Pago ligado (falta ' + variavel + ' no serviço)' };
  if (typeof o.fetch !== 'function') return { disponivel: false, motivo: 'consulta sem acesso à rede' };
  const a = await lancamentos(Object.assign({}, o, { token }), per);
  if (a.erro) return { disponivel: false, motivo: 'não deu pra ler os relatórios do Mercado Pago: ' + a.erro + ' — não é "nenhum lançamento"' };
  if (!a.usados.length && !a.falharam.length) return { disponivel: false, motivo: 'nenhum relatório de Liberações pronto cobre este período (a conta tem ' + a.naConta + ' relatório(s) no total). Gerar um é o comando mp-relatorio=gerar, do admin.' };
  a.hoje = o.hoje;
  const base = { disponivel: true, periodo: per, dia_e_o_da: 'liberação do dinheiro (não o da venda)', relatorios_lidos: a.usados.slice(0, 12).map((u) => ({ de: u.de, ate: u.ate, lancamentos: u.lancamentos })).concat(a.usados.length > 12 ? [{ e_mais: a.usados.length - 12 }] : []), avisos: avisosDe(a, per) };

  /* ── uma venda ── */
  if (inp.venda != null && String(inp.venda).trim() !== '') {
    const id = identificador(inp.venda);
    if (!id) throw new Error('venda inválida: use o número da venda, do pacote ou do envio');
    const dela = a.linhas.filter((x) => x.venda === id || x.pacote === id || x.remessa === id || x.referencia === id).sort((x, y) => x.dia.localeCompare(y.dia));
    const s = novoSomador(); dela.forEach((x) => somar(s, x));
    return Object.assign(base, { venda: id, total: emReais(s), liquido: r2(s.credito - s.debito),
      lancamentos: dela.slice(0, MAX_LINHAS_DA_VENDA).map((x) => { const l = { dia: x.dia, descricao: x.descricao, entrou: x.credito == null ? null : r2(x.credito), saiu: x.debito == null ? null : r2(x.debito), bruto: x.bruto == null ? null : r2(x.bruto), tarifa: x.tarifa == null ? null : r2(x.tarifa), envio: x.envio == null ? null : r2(x.envio), venda: x.venda, pacote: x.pacote, remessa: x.remessa, modo_envio: x.modo_envio }; if (x.ligado) l.ligado_a_venda_pelo = x.ligado; return l; }),
      leia: dela.length ? 'Os lançamentos desta venda no saldo do Mercado Pago, no período pedido (o dia é o da liberação). `tarifa` e `envio` são o que foi descontado naquele lançamento (negativo = descontado; positivo = devolvido). Lançamento fora do período pedido não aparece: alargue o período.' : 'Nenhum lançamento com este número no período pedido — o dinheiro pode ter sido liberado em outro período (alargue), ou a venda não passou pelo saldo.' }, dela.length > MAX_LINHAS_DA_VENDA ? { cortado: 'só os ' + MAX_LINHAS_DA_VENDA + ' primeiros de ' + dela.length } : {});
  }

  const filtro = String(inp.descricao == null ? '' : inp.descricao).trim().toLowerCase();

  /* ── venda a venda ── */
  if (inp.por_venda === true) {
    const m = new Map(); let semChave = 0;
    for (const x of a.linhas) {
      const k = chaveDaVenda(x);
      if (!k) { semChave++; continue; }
      let v = m.get(k);
      if (!v) { v = { chave: k, venda: null, pacote: null, remessas: new Set(), de: x.dia, ate: x.dia, s: novoSomador(), por: new Map() }; m.set(k, v); }
      if (x.venda) v.venda = x.venda; if (x.pacote) v.pacote = x.pacote; if (x.remessa) v.remessas.add(x.remessa);
      if (x.dia < v.de) v.de = x.dia; if (x.dia > v.ate) v.ate = x.dia;
      somar(v.s, x);
      const p = v.por.get(x.descricao) || { c: 0, d: 0, n: 0 }; p.c += x.credito || 0; p.d += x.debito || 0; p.n++; v.por.set(x.descricao, p);
    }
    let vendas = Array.from(m.values());
    if (filtro) vendas = vendas.filter((v) => Array.from(v.por.keys()).some((d) => d.toLowerCase() === filtro));
    vendas.sort((x, y) => x.chave.localeCompare(y.chave));
    const paginas = Math.max(1, Math.ceil(vendas.length / POR_PAGINA));
    const pagina = Math.min(paginas, Math.max(1, parseInt(inp.pagina, 10) || 1));
    return Object.assign(base, { filtro_descricao: filtro || null, total_vendas: vendas.length, pagina, total_paginas: paginas, lancamentos_sem_venda: semChave,
      vendas: vendas.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA).map((v) => Object.assign({ venda: v.venda, pacote: v.pacote, remessas: Array.from(v.remessas).slice(0, 6), primeiro_dia: v.de, ultimo_dia: v.ate }, emReais(v.s), { liquido: r2(v.s.credito - v.s.debito),
        por_descricao: Object.fromEntries(Array.from(v.por.entries()).map(([d, p]) => [d, { n: p.n, entrou: r2(p.c), saiu: r2(p.d) }])) })),
      leia: 'Uma linha por venda (pelo número da venda; sem ele, o do pacote, o do envio ou o do movimento): o que entrou e saiu do saldo por causa dela NO PERÍODO pedido, a tarifa e o envio descontados (negativo = descontado) e o total por descrição. Pra cruzar com `pedidos_do_periodo`: o `pedido_no_marketplace` de lá é a `venda` (ou o `pacote`) daqui. O dia é o da liberação: uma venda pode ter lançamentos fora do período pedido.' });
  }

  /* ── o resumo por descrição ── */
  const porDesc = new Map(), total = novoSomador(), porDia = new Map();
  for (const x of a.linhas) {
    if (filtro && x.descricao.toLowerCase() !== filtro) continue;
    if (!porDesc.has(x.descricao)) porDesc.set(x.descricao, { s: novoSomador(), vendas: new Set() });
    const g = porDesc.get(x.descricao); somar(g.s, x); const k = chaveDaVenda(x); if (k) g.vendas.add(k);
    somar(total, x);
    if (filtro) { if (!porDia.has(x.dia)) porDia.set(x.dia, novoSomador()); somar(porDia.get(x.dia), x); }
  }
  const linhas = Array.from(porDesc.entries()).map(([d, g]) => Object.assign({ descricao: d }, emReais(g.s), { vendas: g.vendas.size })).sort((x, y) => y.lancamentos - x.lancamentos);
  const r = Object.assign(base, { filtro_descricao: filtro || null, total: Object.assign(emReais(total), { liquido: r2(total.credito - total.debito) }), por_descricao: linhas.slice(0, MAX_DESCRICOES),
    leia: 'Cada linha é uma descrição do extrato do Mercado Pago somada no período: `entrou` e `saiu` são o saldo; `tarifa` e `envio` são o que foi descontado dentro dos lançamentos (negativo = descontado, positivo = devolvido) — já estão dentro do `entrou`/`saiu`, não some de novo. payment = venda liberada; refund = reembolso; mediation = dinheiro retido/devolvido numa reclamação; reserve_for_* = reserva que entra e sai (olhe o líquido); payout = saque pra conta bancária. O dia é o da LIBERAÇÃO, não o da venda: o total do período não bate no centavo com a fatura do ML — venda a venda (`por_venda`) é que bate. O DIFAL não vem aqui: está na fatura do ML.' });
  if (filtro) { const ds = Array.from(porDia.keys()).sort(); r.por_dia = ds.slice(0, MAX_DIAS_ABERTOS).map((d) => Object.assign({ dia: d }, emReais(porDia.get(d)))); if (ds.length > MAX_DIAS_ABERTOS) r.avisos.push('Só os ' + MAX_DIAS_ABERTOS + ' primeiros dias de ' + ds.length + '.'); }
  return r;
}

const FERRAMENTA = { name: 'extrato_mercado_pago',
  description: 'O extrato do Mercado Pago (relatório de Liberações) num período: o que entrou e saiu do saldo da conta — vendas liberadas, tarifas e envios descontados, reembolsos, mediações (dinheiro retido ou devolvido em reclamação), reservas e saques. Três jeitos: o resumo por descrição (padrão; com `descricao`, o dia a dia dela); os lançamentos de UMA venda (`venda` = número da venda, do pacote ou do envio); e venda a venda (`por_venda`: 200 por página, pra cruzar com pedidos_do_periodo). O dia é o da LIBERAÇÃO do dinheiro, não o da venda. Use pra saber quanto saiu em mediação/reembolso, conferir o que uma venda realmente rendeu no saldo, ou achar lançamento que o dashboard não conta. Sem dado de comprador. O DIFAL não vem aqui (está em fatura_mercado_livre).',
  input_schema: { type: 'object', properties: { de: { type: 'string', description: 'primeiro dia (da liberação), AAAA-MM-DD' }, ate: { type: 'string', description: 'último dia (incluído), AAAA-MM-DD' },
    descricao: { type: 'string', description: 'só esta descrição do extrato, exata (ex.: mediation, refund, payment, shipping, payout); no resumo traz também o dia a dia; com por_venda, só as vendas que a têm' },
    venda: { type: 'string', description: 'o número de UMA venda, pacote ou envio do Mercado Livre: devolve os lançamentos dela' },
    por_venda: { type: 'boolean', description: 'true = uma linha por venda (paginado)' },
    pagina: { type: 'integer', description: 'a página de por_venda (começa em 1)' } }, required: ['de', 'ate'] } };

module.exports = { consultar, lancamentos, relatoriosProntos, inteiros, ligarPelaRemessa, FERRAMENTA, linhasDoCsv, chaveDaVenda, PASTA, MAX_ARQUIVOS, POR_PAGINA, _listas };
