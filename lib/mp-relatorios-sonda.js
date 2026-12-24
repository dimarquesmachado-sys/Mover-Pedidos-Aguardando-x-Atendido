'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   SONDA DOS RELATÓRIOS DO MERCADO PAGO (24/12/2026) — só leitura.

   O dono (24/12), sobre conferir o que o Mercado Livre desconta (o DIFAL de dezembro foi pago em 18/12 e não estava na fatura que o
   sistema lê): "pq vc nao puxa e cruza sempre c mercado pago? Nao rola ficar baixando tabela nao. Tenho mto q fazer" e, antes:
   "não quero ter buracos de lançamentos na nossa operação … preciso ter o valor correto do cálculo na vírgula, no centavo".

   O QUE É: o Mercado Pago tem dois relatórios oficiais pela API (documentação "Relatórios", conferida em 24/12/2026):
     · Liberações       — /v1/account/release_report     (tudo o que foi liberado e descontado da conta)
     · Dinheiro em conta — /v1/account/settlement_report  (as transações que mexem no saldo)
   Cada um tem `/config` (como está configurado e se a geração automática está ligada), `/list` (os relatórios já gerados) e
   `/<arquivo>` (baixa um, em CSV). Esta sonda faz SÓ esses GET, pra responder antes de construir o leitor: o token da empresa
   alcança? já existe relatório gerado? que colunas e que descrições ele traz?

   O QUE ELA NÃO FAZ: não GERA relatório, não liga o agendamento, não muda configuração (são POST/PUT/DELETE — escrita na conta
   do Mercado Pago, que o dono autoriza à parte). Do arquivo baixado NÃO sai linha nenhuma: só o cabeçalho, a contagem de linhas e
   a contagem por DESCRIÇÃO/TIPO (pagador, pedido e valor de uma transação ficam de fora). Token nunca sai.
   ───────────────────────────────────────────────────────────────────────────── */

const { comPrazo } = require('./checkout/com-prazo');
const CSV = require('./planilha-csv');

const MP = 'https://api.mercadopago.com';
const RELATORIOS = [['liberacoes', '/v1/account/release_report'], ['dinheiro_em_conta', '/v1/account/settlement_report']];
const PRAZO_PASSO_MS = 20000;
const PRAZO_TOTAL_MS = 75000;        /* a sonda inteira (são até 6 GET) */
const MINIMO_PRA_OUTRO_PASSO_MS = 2000;
const MAX_JSON = 1024 * 1024;       /* bytes de uma resposta de configuração/lista */
const MAX_NA_LISTA = 10;            /* relatórios mostrados de cada lista (os mais novos) */
const MAX_ARQUIVO = 8 * 1024 * 1024; /* bytes: o download PARA quando passa disto (Codex #1652: conferir depois de baixar tudo não protege a memória) */
const MAX_GRUPOS = 60;
const NOME_ARQUIVO = /^[A-Za-z0-9._-]{1,200}$/;
const COLUNAS_CONTADAS = ['RECORD_TYPE', 'DESCRIPTION', 'TRANSACTION_TYPE', 'TAX_DETAIL'];
/* (24/12, com os comandos autorizados) o TOTAL por grupo: é o que responde "o DIFAL está aqui? quanto?" sem mostrar transação.
   Soma estas colunas (as que o arquivo tiver) por valor de cada coluna de `SOMADAS_POR`. Valor que não dá pra ler não vira zero:
   é contado em `ilegiveis`. */
const SOMADAS_POR = ['DESCRIPTION', 'TAX_DETAIL'];
const COLUNAS_SOMADAS = ['NET_CREDIT_AMOUNT', 'NET_DEBIT_AMOUNT', 'MP_FEE_AMOUNT', 'SHIPPING_FEE_AMOUNT', 'TAXES_AMOUNT'];
/* "1234.56", "1.234,56", "-12,30" → número; vazio → 0 (não houve); o que não é número → null */
function numeroDoCsv(v) {
  let t = String(v == null ? '' : v).trim();
  if (t === '') return 0;
  if (t.includes(',') && t.lastIndexOf(',') > t.lastIndexOf('.')) t = t.replace(/\./g, '').replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}
const semSegredo = (t) => String(t).replace(/(\b(?:access_token|refresh_token|token|client_secret|k)=)[^&\s"'<>]*/gi, '$1[omitido]').replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]+/g, '$1[omitido]');

/* a configuração: tudo menos o que é dado de conexão ou de gente (SFTP, e-mails) */
function configSemSegredo(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return null;
  const o = {};
  for (const k of Object.keys(c)) {
    if (k === 'notification_email_list') o[k] = Array.isArray(c[k]) ? c[k].length + ' e-mail(s) [omitidos]' : null;
    else if (k === 'columns') o[k] = Array.isArray(c[k]) ? c[k].map((x) => String((x && x.key) || '').slice(0, 60)) : null;
    else if (k === 'frequency') o[k] = (c[k] && typeof c[k] === 'object' && !Array.isArray(c[k])) ? { type: c[k].type == null ? null : String(c[k].type).slice(0, 20), value: Number.isFinite(c[k].value) ? c[k].value : null, hour: Number.isFinite(c[k].hour) ? c[k].hour : null } : null;
    else if (c[k] == null || typeof c[k] === 'number' || typeof c[k] === 'boolean') o[k] = c[k];
    else if (typeof c[k] === 'string') o[k] = semSegredo(c[k]).slice(0, 120);
    else o[k] = '[omitido pela sonda]';   /* objeto que a sonda não conhece não sai */
  }
  return o;
}
const CAMPOS_DA_LISTA = ['id', 'file_name', 'begin_date', 'end_date', 'generation_date', 'created_from', 'status', 'format', 'sub_type'];
function listaResumida(l) {
  if (!Array.isArray(l)) return null;
  const ord = l.filter((x) => x && typeof x === 'object').slice().sort((a, b) => String(b.generation_date || '').localeCompare(String(a.generation_date || '')));
  return { total: ord.length, os_mais_novos: ord.slice(0, MAX_NA_LISTA).map((x) => { const o = {}; for (const k of CAMPOS_DA_LISTA) if (x[k] != null) o[k] = typeof x[k] === 'string' ? x[k].slice(0, 200) : x[k]; return o; }) };
}
/* do CSV: o separador, o cabeçalho, quantas linhas e a contagem por descrição/tipo — nenhuma linha sai.
   (Codex #1652) O arquivo é lido por `lib/planilha-csv` (aspas, separador e quebra de linha DENTRO das aspas): cortar a linha no
   separador deslocava as colunas quando um valor vinha como "21,76" — a contagem pegava outro campo. */
function resumoDoCsv(buf) {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(String(buf == null ? '' : buf), 'utf8');
  if (!b.length) return { linhas: 0 };
  let cab = null, quais = [], somar = [];
  const lido = CSV.ler(b, { colunas: (l) => {
    cab = l.map((c) => String(c == null ? '' : c).trim().slice(0, 60));
    quais = COLUNAS_CONTADAS.filter((c) => cab.includes(c));
    somar = COLUNAS_SOMADAS.filter((c) => cab.includes(c));
    return quais.concat(somar).map((c) => cab.indexOf(c));
  } });
  if (!lido.ok || !cab) return { erro: 'o arquivo não pôde ser lido como CSV (' + String((lido && lido.erro) || 'sem cabeçalho').slice(0, 120) + ')' };
  const r = { separador: lido.separador, colunas: cab, linhas: lido.linhas.length - 1, contagem: {} };
  const grupo = (l, i) => String(l[i] == null ? '' : l[i]).trim().slice(0, 80) || '(vazio)';
  quais.forEach((col, i) => {
    const m = new Map();
    for (let k = 1; k < lido.linhas.length; k++) { const v = grupo(lido.linhas[k], i); m.set(v, (m.get(v) || 0) + 1); }
    const ord = Array.from(m.entries()).sort((x, y) => y[1] - x[1]);
    r.contagem[col] = Object.fromEntries(ord.slice(0, MAX_GRUPOS));
    if (ord.length > MAX_GRUPOS) r.contagem[col + '_e_mais'] = ord.length - MAX_GRUPOS;
  });
  if (somar.length) {
    r.somas = {};
    for (const por of SOMADAS_POR) {
      const i = quais.indexOf(por);
      if (i < 0) continue;
      const m = new Map();
      for (let k = 1; k < lido.linhas.length; k++) {
        const g = grupo(lido.linhas[k], i);
        if (!m.has(g)) m.set(g, { linhas: 0, centavos: somar.map(() => 0), ilegiveis: 0 });
        const a = m.get(g); a.linhas++;
        somar.forEach((c, j) => { const n = numeroDoCsv(lido.linhas[k][quais.length + j]); if (n == null) a.ilegiveis++; else a.centavos[j] += Math.round(n * 100); });
      }
      const ord = Array.from(m.entries()).sort((x, y) => y[1].linhas - x[1].linhas).slice(0, MAX_GRUPOS);
      r.somas[por] = Object.fromEntries(ord.map(([g, a]) => { const o = { linhas: a.linhas }; somar.forEach((c, j) => { o[c] = a.centavos[j] / 100; }); if (a.ilegiveis) o.ilegiveis = a.ilegiveis; return [g, o]; }));
    }
  }
  return r;
}

/* o corpo de uma resposta, em bytes, ATÉ o teto: passou, para de ler e solta a conexão (o resto do arquivo não é baixado).
   Devolve { buf } ou { grande: true }. O tamanho que o servidor diz (content-length) já decide antes de ler.
   A leitura é pelo iterador do corpo, que vale pro `node-fetch` 2 (o fetch do serviço — o corpo dele é um fluxo do Node, SEM
   `getReader`) e pro fetch nativo; resposta que não dá pra ler aos pedaços é recusada, não lida inteira. */
async function corpoAteOTeto(resp, teto, soltar) {
  const dito = Number(resp.headers && typeof resp.headers.get === 'function' && resp.headers.get('content-length'));
  if (Number.isFinite(dito) && dito > teto) { soltar(); return { grande: true }; }
  const corpo = resp.body;
  if (!corpo || typeof corpo[Symbol.asyncIterator] !== 'function') { soltar(); throw new Error('a resposta não pôde ser lida aos pedaços'); }
  const pedacos = []; let total = 0;
  for await (const p of corpo) {
    const b = Buffer.isBuffer(p) ? p : Buffer.from(p);
    total += b.length;
    if (total > teto) { soltar(); return { grande: true }; }
    pedacos.push(b);
  }
  return { buf: Buffer.concat(pedacos, total) };
}

/**
 * o: { token (o do Mercado Pago da empresa), fetch, arquivo? (true = olha também o relatório mais novo de cada lista), prazoPassoMs? }
 */
async function sondarMP(o) {
  const x = o || {};
  const passos = [];
  const fim = (ok, extra) => Object.assign({ ok, sonda: 'mercado-pago-relatorios', feita_em: new Date().toISOString(), passos,
    leia: 'Sonda SÓ LEITURA: cada passo é um GET ao Mercado Pago. Não gera relatório, não liga agendamento, não muda configuração. Do arquivo de um relatório saem só o cabeçalho, a quantidade de linhas e, por descrição/tipo/imposto, a contagem e o TOTAL (`somas`) — nenhuma transação, nenhum pagador. `scheduled: true` na configuração = a geração automática está ligada. Lista vazia = nunca foi gerado relatório nesta conta (gerar é um POST, que a sonda não faz — é o comando `mp-relatorio=gerar`). 401/403 = o token da empresa não alcança os relatórios.' }, extra || {});
  if (!x.token || typeof x.fetch !== 'function') return fim(false, { erro: 'sem o token do Mercado Pago desta empresa' });
  const prazo = Number(x.prazoPassoMs) > 0 ? Number(x.prazoPassoMs) : PRAZO_PASSO_MS;
  const acaba = Date.now() + (Number(x.prazoTotalMs) > 0 ? Number(x.prazoTotalMs) : PRAZO_TOTAL_MS);
  const cab = { Authorization: 'Bearer ' + x.token, Accept: 'application/json' };
  /* um GET. Devolve { reg, corpo }: corpo = o JSON (ou o Buffer do arquivo, com `arquivo`), ou null quando não há o que ler */
  const pedir = async (nome, caminho, arquivo) => {
    const reg = { passo: nome, pedido: 'GET ' + caminho };
    passos.push(reg);
    const resta = acaba - Date.now();
    if (resta < MINIMO_PRA_OUTRO_PASSO_MS) { reg.pulado = 'a sonda chegou ao prazo total antes deste passo'; return { reg, corpo: null }; }
    const teto = arquivo ? MAX_ARQUIVO : MAX_JSON;
    const r = await comPrazo(Math.min(prazo, resta), async (sinal) => {
      const ac = new AbortController();
      if (sinal) { if (sinal.aborted) ac.abort(); else sinal.addEventListener('abort', () => ac.abort(), { once: true }); }
      const resp = await x.fetch(MP + caminho, { method: 'GET', headers: cab, signal: ac.signal });
      const c = await corpoAteOTeto(resp, teto, () => { try { ac.abort(); } catch (e) { /* já soltou */ } });
      return { http: resp.status, buf: c.buf || null, grande: c.grande === true };
    }, () => ({ http: null, erro: 'sem resposta no prazo' })).catch((e) => ({ http: null, erro: 'não respondeu (' + String((e && e.message) || e).slice(0, 100) + ')' }));
    reg.http = r.http;
    if (r.erro) { reg.erro = semSegredo(r.erro); return { reg, corpo: null }; }
    if (r.grande) { reg.pulado = 'a resposta passa de ' + teto + ' bytes — a sonda parou de baixar'; return { reg, corpo: null }; }
    if (!(r.http >= 200 && r.http < 300)) {
      let m = null; try { const j = JSON.parse(r.buf.toString('utf8')); m = j && (j.message || j.error); } catch (e) { /* corpo que não é JSON não sai */ }
      if (m != null && typeof m !== 'object') reg.resposta_do_mp = semSegredo(m).slice(0, 200);
      return { reg, corpo: null };
    }
    if (arquivo) return { reg, corpo: r.buf };
    let corpo = null; try { corpo = JSON.parse(r.buf.toString('utf8')); } catch (e) { reg.erro = 'a resposta não é JSON'; }
    return { reg, corpo };
  };
  for (const [nome, base] of RELATORIOS) {
    const c = await pedir(nome + ': a configuração', base + '/config');
    if (c.corpo) c.reg.resposta = configSemSegredo(c.corpo);
    const l = await pedir(nome + ': os relatórios já gerados', base + '/list');
    const lista = l.corpo ? listaResumida(l.corpo) : null;
    if (l.corpo) { if (lista) l.reg.resposta = lista; else l.reg.erro = 'a lista não veio como lista'; }
    if (x.arquivo === true && lista && lista.total) {
      const novo = lista.os_mais_novos.find((r) => r.file_name && NOME_ARQUIVO.test(r.file_name) && /\.csv$/i.test(r.file_name));
      if (!novo) passos.push({ passo: nome + ': o relatório mais novo', pulado: 'nenhum dos mais novos tem nome de arquivo CSV' });
      else {
        const a = await pedir(nome + ': o relatório mais novo (só cabeçalho e contagens)', base + '/' + novo.file_name, true);
        if (a.corpo != null) a.reg.resposta = Object.assign({ periodo: { de: novo.begin_date || null, ate: novo.end_date || null } }, resumoDoCsv(a.corpo));
      }
    }
  }
  return fim(passos.some((p) => p.http >= 200 && p.http < 300));
}

module.exports = { sondarMP, resumoDoCsv, numeroDoCsv, configSemSegredo, listaResumida, corpoAteOTeto, semSegredo, RELATORIOS, MAX_NA_LISTA, MAX_ARQUIVO, MAX_JSON };
