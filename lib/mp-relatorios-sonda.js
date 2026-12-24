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
const { ler: lerCsv } = require('./planilha-csv');

const MP = 'https://api.mercadopago.com';
const RELATORIOS = [['liberacoes', '/v1/account/release_report'], ['dinheiro_em_conta', '/v1/account/settlement_report']];
const PRAZO_PASSO_MS = 20000;
const MAX_NA_LISTA = 10;            /* relatórios mostrados de cada lista (os mais novos) */
const MAX_ARQUIVO = 8 * 1024 * 1024; /* não lê arquivo maior que isto */
const MAX_GRUPOS = 60;
const NOME_ARQUIVO = /^[A-Za-z0-9._-]{1,200}$/;
const COLUNAS_CONTADAS = ['RECORD_TYPE', 'DESCRIPTION', 'TRANSACTION_TYPE'];
const semSegredo = (t) => String(t).replace(/(\b(?:access_token|refresh_token|token|client_secret|k)=)[^&\s"'<>]*/gi, '$1[omitido]').replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]+/g, '$1[omitido]');

/* a configuração: tudo menos o que é dado de conexão ou de gente (SFTP, e-mails) */
function configSemSegredo(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return null;
  const o = {};
  for (const k of Object.keys(c)) {
    if (k === 'sftp_info') o[k] = c[k] ? '[omitido pela sonda]' : null;
    else if (k === 'notification_email_list') o[k] = Array.isArray(c[k]) ? c[k].length + ' e-mail(s) [omitidos]' : null;
    else if (k === 'columns') o[k] = Array.isArray(c[k]) ? c[k].map((x) => String((x && x.key) || '').slice(0, 60)) : null;
    else o[k] = (c[k] == null || typeof c[k] !== 'object') ? (typeof c[k] === 'string' ? c[k].slice(0, 120) : c[k]) : JSON.parse(JSON.stringify(c[k]));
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
   (Codex #1652: lido pelo leitor de CSV que respeita aspas — `lib/planilha-csv` —, não por split: "21,76" entre aspas não desloca
   as colunas e a quebra de linha dentro das aspas não vira registro a mais. Só as colunas contadas viram texto.) */
function resumoDoCsv(entrada) {
  const buf = Buffer.isBuffer(entrada) ? entrada : Buffer.from(String(entrada), 'utf8');
  if (!buf.length || !buf.toString('utf8').trim()) return { linhas: 0 };
  let cab = null, idx = [];
  const lido = lerCsv(buf, { colunas: (l) => {
    if (l.every((c) => c == null || String(c).trim() === '')) return null;   /* (linha em branco antes do cabeçalho) */
    cab = l.map((c) => String(c == null ? '' : c).trim().slice(0, 60));
    idx = COLUNAS_CONTADAS.map((c) => cab.indexOf(c));
    return idx.filter((k) => k >= 0);
  } });
  if (!lido.ok) return { linhas: 0, erro: String(lido.erro).slice(0, 200) };
  if (!cab) return { linhas: 0 };
  const dados = lido.linhas.slice(1).filter((l) => l.some((c) => c != null && String(c).trim() !== ''));
  const r = { separador: lido.separador, colunas: cab, linhas: dados.length, contagem: {} };
  let pos = 0;
  for (let j = 0; j < COLUNAS_CONTADAS.length; j++) {
    if (idx[j] < 0) continue;
    const col = COLUNAS_CONTADAS[j], p = pos++;
    const m = new Map();
    for (const l of dados) { const v = String(l[p] == null ? '' : l[p]).trim().slice(0, 80) || '(vazio)'; m.set(v, (m.get(v) || 0) + 1); }
    const ord = Array.from(m.entries()).sort((x, y) => y[1] - x[1]);
    r.contagem[col] = Object.fromEntries(ord.slice(0, MAX_GRUPOS));
    if (ord.length > MAX_GRUPOS) r.contagem[col + '_e_mais'] = ord.length - MAX_GRUPOS;
  }
  return r;
}

/* o corpo da resposta com TETO: passou de `max` bytes, aborta o download (Codex #1652 — resp.text() trazia o arquivo inteiro pra memória) */
async function corpoComTeto(resp, max, abortar) {
  const cl = Number(resp.headers && typeof resp.headers.get === 'function' ? resp.headers.get('content-length') : NaN);
  if (cl > max) { try { abortar(); } catch (e) { /* segue */ } return { grande: cl }; }
  if (resp.body && typeof resp.body.getReader === 'function') {
    const rd = resp.body.getReader(), partes = [];
    let total = 0;
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      total += value.length;
      if (total > max) { try { await rd.cancel(); } catch (e) { /* segue */ } try { abortar(); } catch (e) { /* segue */ } return { grande: total }; }
      partes.push(Buffer.from(value));
    }
    return { buf: Buffer.concat(partes) };
  }
  const t = Buffer.from(await resp.text(), 'utf8');   /* (resposta sem fluxo: só nos testes) */
  return t.length > max ? { grande: t.length } : { buf: t };
}

/**
 * o: { token (o do Mercado Pago da empresa), fetch, arquivo? (true = olha também o relatório mais novo de cada lista), prazoPassoMs? }
 */
async function sondarMP(o) {
  const x = o || {};
  const passos = [];
  const fim = (ok, extra) => Object.assign({ ok, sonda: 'mercado-pago-relatorios', feita_em: new Date().toISOString(), passos,
    leia: 'Sonda SÓ LEITURA: cada passo é um GET ao Mercado Pago. Não gera relatório, não liga agendamento, não muda configuração. Do arquivo de um relatório saem só o cabeçalho, a quantidade de linhas e a contagem por descrição/tipo — nenhuma transação. `scheduled: true` na configuração = a geração automática está ligada. Lista vazia = nunca foi gerado relatório nesta conta (gerar é um POST, que a sonda não faz). 401/403 = o token da empresa não alcança os relatórios.' }, extra || {});
  if (!x.token || typeof x.fetch !== 'function') return fim(false, { erro: 'sem o token do Mercado Pago desta empresa' });
  const prazo = Number(x.prazoPassoMs) > 0 ? Number(x.prazoPassoMs) : PRAZO_PASSO_MS;
  const cab = { Authorization: 'Bearer ' + x.token, Accept: 'application/json' };
  const pedir = async (nome, caminho, texto) => {
    const reg = { passo: nome, pedido: 'GET ' + caminho };
    const r = await comPrazo(prazo, async (sinal) => {
      const ac2 = new AbortController();
      sinal.addEventListener('abort', () => ac2.abort());
      const resp = await x.fetch(MP + caminho, { method: 'GET', headers: cab, signal: ac2.signal });
      if (texto && resp.status >= 200 && resp.status < 300) {
        const c = await corpoComTeto(resp, MAX_ARQUIVO, () => ac2.abort());
        return { http: resp.status, txt: c.buf, grande: c.grande };
      }
      return { http: resp.status, txt: await resp.text() };
    }, () => ({ http: null, erro: 'sem resposta no prazo' })).catch((e) => ({ http: null, erro: 'não respondeu (' + String((e && e.message) || e).slice(0, 100) + ')' }));
    reg.http = r.http;
    if (r.erro) reg.erro = semSegredo(r.erro);
    passos.push(reg);
    if (r.erro || !(r.http >= 200 && r.http < 300)) {
      if (!r.erro) { let m = null; try { const j = JSON.parse(r.txt); m = j && (j.message || j.error); } catch (e) { /* corpo que não é JSON não sai */ } if (m) reg.resposta_do_mp = semSegredo(m).slice(0, 200); }
      return { reg, corpo: null };
    }
    if (texto) { if (r.grande) { reg.pulado = 'arquivo grande demais pra sonda (mais de ' + MAX_ARQUIVO + ' bytes)'; return { reg, corpo: null }; } return { reg, corpo: r.txt }; }
    let corpo = null; try { corpo = JSON.parse(r.txt); } catch (e) { reg.erro = 'a resposta não é JSON'; }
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
        if (a.corpo != null) {
          a.reg.resposta = Object.assign({ periodo: { de: novo.begin_date || null, ate: novo.end_date || null } }, resumoDoCsv(a.corpo));
        }
      }
    }
  }
  return fim(passos.some((p) => p.http >= 200 && p.http < 300));
}

module.exports = { sondarMP, resumoDoCsv, configSemSegredo, listaResumida, RELATORIOS, MAX_NA_LISTA };
