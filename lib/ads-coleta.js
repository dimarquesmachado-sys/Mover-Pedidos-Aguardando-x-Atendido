'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   PRODUCT ADS — A LEITURA REAL DE CADA DIA (23/12/2026). O dono autorizou no chat: "Sem problemas ler dados ads" … "Só nao
   podemos ferir as normas do mlivre e de repente eles nos bloquearem, pois este ano ficaram rígidos qto a IAs operando no
   sistema". A autorização e os limites estão em docs/PRODUCT-ADS-LEITURA-AUTORIZACAO.md (seções 3 a 8).

   O QUE FAZ: uma rodada por noite, na rotina da madrugada da empresa (lib/checkout/noturna-empresa): lê o anunciante,
   as campanhas e as métricas dos Ad Groups de cada campanha de UM dia — e grava a foto desse dia em
   `<cache da empresa>/agentes-preco/ads-ml/AAAA-MM-DD.json`. Fotos com mais de 13 meses são apagadas.

   QUAL DIA: anteontem (D-2). A madrugada roda antes das 10h, e o ML só consolida as métricas do dia anterior depois das
   10h (a página oficial); antes disso "ontem" vem parcial. D-2 já está consolidado. (A atribuição de venda segue até 14
   dias depois do clique: a foto é do que o ML dizia naquele dia — ela registra `lido_em`.)

   AS NORMAS DO ML (a condição do dono):
     · só a API oficial, com o token DA PRÓPRIA EMPRESA (o mesmo do envio de NF) — o transporte só aceita GET e só pra
       `https://api.mercadolibre.com/`; as rotas vêm do catálogo de `lib/ads-leitura.js` (documentação vigente);
     · 1 rodada por dia: a TENTATIVA do dia é anotada ANTES da 1ª chamada (`AAAA-MM-DD.tentativa.json`), então nem a foto
       já gravada nem uma tentativa que falhou é refeita no mesmo dia — rodar a madrugada de novo à mão (`/rodar-noturna`)
       não manda outra rodada pro ML (Codex #1507); a falha continua aparecendo como erro na etapa. O dia que falhou fica
       sem foto (amanhã lê o D-2 de amanhã — nunca duas rodadas num dia);
     · pausa ENTRE TODAS as chamadas, no transporte (inclusive entre as páginas das campanhas — Codex #1507); teto de
       chamadas por rodada;
     · 429, 5xx, falha de rede ou resposta fora do formato → a rodada PARA (nada de insistir) e a etapa aparece como erro;
     · nada é escrito no ML. Nenhuma IA age na conta.

   NÚMERO ERRADO É PIOR QUE NÚMERO AUSENTE: métrica que não veio fica null (nunca zero); uma campanha cujos grupos não
   vieram derruba a rodada inteira — não grava foto pela metade como se fosse o dia inteiro.

   Só roda nas empresas autorizadas (`leituraRealAutorizada` de lib/ads-leitura — a Girassol e, desde 23/12, a AMBTotal):
   nas outras a madrugada nem cria a etapa.
   ───────────────────────────────────────────────────────────────────────────── */

const fs = require('fs');
const path = require('path');
const L = require('./ads-leitura');
const EMPRESAS = require('./empresas');
const { comPrazo } = require('./checkout/com-prazo');

const PASTA = path.join('agentes-preco', 'ads-ml');
const RETENCAO_DIAS = 396;           /* 13 meses (a seção 5 da autorização) */
const TETO_CHAMADAS = 80;            /* a seção 3 estima ~31 por dia; passou disso, algo está fora do previsto */
const PRAZO_CHAMADA_MS = 20000;
const PAUSA_MS = 400;
/* as leituras em andamento NESTE processo (pasta da empresa + dia) — Codex #1591 */
const _rodando = new Set();
const API = 'https://api.mercadolibre.com/';

function _diaSP(ms) { return new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }); }
function _diaMenos(ms, n) { return new Date(Date.parse(_diaSP(ms) + 'T12:00:00Z') - n * 86400000).toISOString().slice(0, 10); }
function _num(v) { return typeof v === 'number' && Number.isFinite(v) ? v : null; }
/* 23/12 — a 1ª leitura real (AMBTotal) parou com "os grupos da campanha … vieram sem a lista results" e a gente não tinha
   como ver o que o ML mandou. O erro passa a dizer o FORMATO da resposta — o tipo e os NOMES dos campos de cima, nunca os
   valores (nada de dado de ninguém) —, pra decidir pelo dado e não no chute. */
function _formato(b) {
  if (Array.isArray(b)) return 'uma lista de ' + b.length + ' item(ns)' + (b.length && b[0] && typeof b[0] === 'object' && !Array.isArray(b[0]) ? ' com os campos ' + Object.keys(b[0]).slice(0, 12).join(',') : '');
  if (b && typeof b === 'object') { const k = Object.keys(b); return k.length ? 'os campos ' + k.slice(0, 12).join(',') + (k.length > 12 ? ' (+' + (k.length - 12) + ')' : '') : 'um objeto vazio'; }
  return typeof b;
}
/* 23/12 — O FORMATO REAL das métricas dos grupos de uma campanha (a 2ª leitura da AMBTotal, dia 20/12): o ML mandou "uma
   lista de 1 item com os campos date,results" — uma entrada POR DIA, `[{ date, results: [...] }]`. A página oficial mostra um
   objeto só (`{ date, results }`). Os dois são aceitos: da lista, só a entrada do dia pedido (mais de uma = NAO_SEI); entrada
   sem `results` ou de outro dia = NAO_SEI. Nada é chutado: o que não casa com nenhum dos dois para a rodada. */
function _resultadosDoDia(g, dia, campanha) {
  const erro = (m) => new L.ErroLeitura('NAO_SEI', 'os grupos da campanha ' + campanha + ' ' + m + ' — o ML mandou ' + _formato(g));
  let entrada = g;
  if (Array.isArray(g)) {
    if (!g.length) return [];                        /* lista vazia: nenhum grupo com métrica no dia */
    const doDia = g.filter((e) => e && typeof e === 'object' && e.date === dia);
    if (doDia.length !== 1) throw erro(doDia.length ? 'vieram com o dia ' + dia + ' repetido' : 'vieram sem o dia ' + dia);
    entrada = doDia[0];
  } else if (g && g.date != null && g.date !== dia) throw erro('vieram de outro dia (' + g.date + ')');
  if (!entrada || !Array.isArray(entrada.results)) throw erro('vieram sem a lista results');
  return entrada.results;
}
/* 29/12 — O QUE O ML DISSE AO RECUSAR: a mensagem da resposta de erro, curta e sem nada que pareça token ou código comprido. A madrugada dizia só "respondeu
   403", e a causa (permissão do app, conta, promoção) ficava pra adivinhar → ' (o ML disse: …)' | '' */
function disse(b) {
  const m = b && typeof b === 'object' ? [b.message, b.error].find((x) => typeof x === 'string' && x.trim()) : null;
  return m ? ' (o ML disse: ' + m.replace(/\s+/g, ' ').replace(/[\w.-]{20,}/g, '…').trim().slice(0, 120) + ')' : '';
}
function _metricas(m) { const o = {}; for (const k of L.METRICAS) o[k] = _num(m && m[k]); return o; }

/** O transporte REAL: GET na API do ML com o token da empresa, prazo por chamada. Nunca devolve nem registra o token. */
function transporteML(o) {
  if (!o || typeof o.garantirTokenML !== 'function' || typeof o.fetch !== 'function') throw new Error('ads-coleta: sem o token ou o fetch do ML');
  const dorme = typeof o.dorme === 'function' ? o.dorme : (ms) => new Promise((r) => setTimeout(r, ms));
  const pausa = typeof o.pausaMs === 'number' ? o.pausaMs : PAUSA_MS;
  let token = null;
  let feitas = 0;
  return async ({ metodo, url, cabecalhos }) => {
    if (metodo !== 'GET') throw new Error('ads-coleta: só GET');
    if (typeof url !== 'string' || !url.startsWith(API)) throw new Error('ads-coleta: fora da API do Mercado Livre');
    /* o ritmo mora aqui: toda chamada depois da 1ª espera a pausa — paginação incluída */
    if (feitas++ > 0) await dorme(pausa);
    return comPrazo(o.prazoMs || PRAZO_CHAMADA_MS, async (sinal) => {
      if (!token) token = await o.garantirTokenML();
      if (!token || typeof token !== 'string') return { status: 401, body: { message: 'sem token do Mercado Livre' } };
      const r = await o.fetch(url, { method: 'GET', headers: Object.assign({ Authorization: 'Bearer ' + token }, cabecalhos || {}), signal: sinal });
      let body = null;
      try { body = await r.json(); } catch (e) { body = null; }
      /* 206: a resposta parcial — o ML diz no cabeçalho o que faltou */
      return Object.assign({ status: r.status, body }, r.status === 206 ? { faltando: (r.headers && r.headers.get && r.headers.get('x-content-missing')) || null } : {});
    }, () => ({ status: null, body: { message: 'a chamada passou do prazo' } }));
  };
}

/** Apaga as fotos (e as anotações de tentativa) com mais de 13 meses — só AAAA-MM-DD[.tentativa].json. Devolve quantas apagou. */
function podar(dir, agora) {
  const corte = _diaMenos(agora, RETENCAO_DIAS);
  let n = 0;
  let nomes = [];
  try { nomes = fs.readdirSync(dir); } catch (e) { return 0; }
  for (const f of nomes) {
    const m = /^(\d{4}-\d{2}-\d{2})(\.tentativa)?\.json$/.exec(f);
    if (m && m[1] < corte) { fs.unlinkSync(path.join(dir, f)); n++; }
  }
  return n;
}

/**
 * Lê um dia de Product Ads e grava a foto. o: { empresa, CACHE_DIR, garantirTokenML, fetch, agora?, dia?, dorme?, transporte? }
 * Devolve { dia, pulado } quando a foto do dia já existe; senão a foto gravada. Falha = exceção com o código do ads-leitura.
 */
async function coletarDia(o) {
  const x = o || {};
  const empresa = x.empresa ? EMPRESAS.canonico(String(x.empresa)) : null;
  if (!empresa) throw new Error('ads-coleta: empresa fora do cadastro: ' + x.empresa);
  if (!L.leituraRealAutorizada(empresa)) throw new Error('ads-coleta: leitura real de Ads não autorizada pra ' + empresa);
  if (!x.CACHE_DIR) throw new Error('ads-coleta: sem a pasta da empresa');
  const agora = typeof x.agora === 'number' ? x.agora : Date.now();
  const dia = x.dia || _diaMenos(agora, 2);
  /* 23/12 (Codex #1545): o dia é conferido ANTES de anotar a tentativa — dia inexistente ou fora da janela não gasta tentativa
     nem chamada ao ML */
  if (!L.diaLegivel(dia, agora)) throw new L.ErroLeitura('PARAMETRO_INVALIDO', 'o dia ' + dia + ' não existe ou está fora da janela de ' + L.JANELA_DIAS + ' dias');
  const dir = path.join(x.CACHE_DIR, PASTA);
  const arq = path.join(dir, dia + '.json');
  const arqTent = path.join(dir, dia + '.tentativa.json');
  if (fs.existsSync(arq)) return { dia, pulado: true };
  /* (Codex #1591) a leitura deste dia JÁ ESTÁ RODANDO neste processo (a madrugada, ou outra chamada da rota): não começa
     outra — nem com `refazer`, que apagaria a anotação de quem está lendo. Depois de um reinício a lista está vazia, e o dia
     cortado pode ser refeito. */
  const chave = path.resolve(dir) + '|' + dia;
  if (_rodando.has(chave)) throw new L.ErroLeitura('EM_ANDAMENTO', 'a leitura de ' + dia + ' já está rodando agora');
  const relogio = typeof x.relogio === 'function' ? x.relogio : () => (typeof x.agora === 'number' ? x.agora : Date.now());
  /* a recusa há pouco segura TODA leitura que iria ao ML, venha de onde vier (Codex #1892), e o dia adiado não conta como tentado */
  if ((x.refazer === true || !fs.existsSync(arqTent)) && recusaRecente(x.CACHE_DIR, relogio())) throw new L.ErroLeitura('EM_ESPERA', 'a última leitura de Ads falhou há menos de 15 minutos');
  /* 23/12 — REFAZER, só pelo admin e só com o dia dito (`refazer: true`): a leitura do 18/12 foi cortada por um deploy no meio
     (a tentativa ficou sem erro e sem foto) e a de 20 e 21/12 falhou pelo formato que o #1553 consertou. Sem foto, a tentativa
     velha sai e o dia é lido de novo — continua uma leitura por pedido, com as mesmas pausas. Dia COM foto nunca é refeito. */
  if (x.refazer === true && fs.existsSync(arqTent)) fs.unlinkSync(arqTent);
  /* a tentativa de hoje já foi feita e falhou: não vai de novo ao ML (uma rodada por dia) — e a falha segue visível */
  if (fs.existsSync(arqTent)) {
    let t = null;
    try { t = JSON.parse(fs.readFileSync(arqTent, 'utf8')); } catch (e) { t = null; }
    return { dia, pulado: true, falhou: (t && t.erro) || 'a tentativa de hoje não terminou' };
  }
  fs.mkdirSync(dir, { recursive: true });
  const _anotar = (o2) => { const tmp = arqTent + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(o2)); fs.renameSync(tmp, arqTent); };
  _rodando.add(chave);
  try {
    _anotar({ dia, inicio: new Date(agora).toISOString(), erro: null });
    return await _lerEGravar(x, empresa, agora, dia, dir, arq);
  } catch (e) {
    _recusou(x.CACHE_DIR, relogio(), e, dia);
    try { _anotar({ dia, inicio: new Date(agora).toISOString(), erro: String((e && e.message) || e).slice(0, 300) }); } catch (e2) { /* a anotação de início já trava o dia */ }
    throw e;
  } finally {
    _rodando.delete(chave);
  }
}

async function _lerEGravar(x, empresa, agora, dia, dir, arq) {
  const transporte = x.transporte || transporteML({ garantirTokenML: x.garantirTokenML, fetch: x.fetch, dorme: x.dorme });

  const base = { empresa, site: 'MLB', modo: 'real', transporte, agora };
  const a = await L.criar(base).anunciante();
  const cli = L.criar(Object.assign({}, base, { advertiser_id: a.advertiser_id }));
  const periodo = { date_from: dia, date_to: dia };
  const campanhas = await cli.campanhas(periodo);
  const grupos = [];
  for (const c of campanhas) {
    if (cli.chamadas().length + 1 >= TETO_CHAMADAS) throw new L.ErroLeitura('NAO_SEI', 'mais de ' + TETO_CHAMADAS + ' chamadas numa rodada — parei (a autorização estima ~31)');
    if (!c || !/^\d+$/.test(String(c.id))) throw new L.ErroLeitura('NAO_SEI', 'campanha sem id');
    const g = await cli.adGroupsDaCampanha(String(c.id), periodo);
    for (const r of _resultadosDoDia(g, dia, c.id)) {
      if (!r || r.ad_group_id == null) throw new L.ErroLeitura('NAO_SEI', 'grupo sem ad_group_id na campanha ' + c.id);
      grupos.push({ campanha: String(c.id), ad_group_id: String(r.ad_group_id), metricas: _metricas(r.metrics) });
    }
  }
  const foto = {
    dia, empresa, site: 'MLB', advertiser_id: a.advertiser_id, lido_em: new Date(agora).toISOString(),
    campanhas: campanhas.map((c) => Object.assign(L.linhaDaCampanha(c), { metricas: _metricas(c.metrics) })),
    grupos, chamadas: cli.chamadas().length + 1,
  };
  const tmp = arq + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(foto));
  fs.renameSync(tmp, arq);
  foto.podadas = podar(dir, agora);
  return foto;
}

/** A etapa da madrugada: devolve o texto do resumo; falha = exceção (a etapa aparece como erro e a noite segue). */
async function fotoDaMadrugada(o) {
  /* a mensagem do ErroLeitura já começa pelo código (SEM_PRODUTO_ADS, NAO_SEI…) */
  let f; try { f = await coletarDia(o); } catch (e) { if (e && e.codigo === 'EM_ESPERA') return 'PULADO: ' + e.message + '; o dia fica entre os que faltam'; throw e; }
  if (f.pulado && f.falhou) throw new Error('a leitura de hoje já falhou (' + f.falhou + ') — nova rodada só amanhã (uma por dia)');
  if (f.pulado) return 'foto de ' + f.dia + ' já gravada — nada lido';
  const gastos = f.campanhas.map((c) => c.metricas.cost);
  const semDado = gastos.filter((v) => v == null).length;
  /* gasto que não veio não vira zero: com alguma campanha sem o gasto, o total não é mostrado */
  const gasto = semDado ? 'gasto sem dado em ' + semDado + ' campanha(s)' : 'gasto R$ ' + gastos.reduce((t, v) => t + v, 0).toFixed(2);
  return f.dia + ': ' + f.campanhas.length + ' campanha(s), ' + f.grupos.length + ' grupo(s) · ' + gasto + ' · ' + f.chamadas + ' chamada(s)'
    + (f.podadas ? ' · ' + f.podadas + ' foto(s) antiga(s) apagada(s)' : '');
}

/**
 * 23/12 — UM PERÍODO PRA TRÁS (o dono: "Não tem como pegar mais dias não, 30 dias pra trás por exemplo e já ir compondo
 * nosso histórico … bora agir agora"). Lê dia a dia, do mais antigo pro mais novo, com as MESMAS regras de um dia (uma
 * tentativa por dia lido; o já gravado ou já tentado é pulado sem chamar o ML), com pausa entre os dias — e PARA no 1º erro,
 * sem insistir (a condição do dono: não ferir as normas do ML). A API guarda 90 dias; o período cabe nisso.
 * o: os mesmos de coletarDia + { de, ate }. Devolve { lidos, ja_tinha, falhou: { dia, erro } | null, nao_lidos }.
 */
async function lerPeriodo(o) {
  const x = o || {};
  const agora = typeof x.agora === 'number' ? x.agora : Date.now();
  if (!L.diaLegivel(x.de, agora) || !L.diaLegivel(x.ate, agora) || x.de > x.ate) throw new L.ErroLeitura('PARAMETRO_INVALIDO', 'de e ate: dias que existam, dentro dos ' + L.JANELA_DIAS + ' dias, de ≤ ate');
  const dorme = typeof x.dorme === 'function' ? x.dorme : (ms) => new Promise((r) => setTimeout(r, ms));
  const dias = [];
  for (let t = Date.parse(x.de + 'T12:00:00Z'); ; t += 86400000) { const d = new Date(t).toISOString().slice(0, 10); if (d > x.ate) break; dias.push(d); }
  const r = { lidos: [], ja_tinha: [], falhou: null, nao_lidos: [] };
  for (let i = 0; i < dias.length; i++) {
    if (i > 0) await dorme(PAUSA_MS);
    let f;
    try { f = await coletarDia(Object.assign({}, x, { dia: dias[i], agora, relogio: typeof x.agora === 'number' ? () => x.agora : Date.now })); } catch (e) {
      r.falhou = { dia: dias[i], erro: String((e && e.message) || e).slice(0, 300) };
      r.nao_lidos = dias.slice(i + 1);
      break;
    }
    (f.pulado ? r.ja_tinha : r.lidos).push(dias[i]);
  }
  return r;
}
/* A RECUSA É UMA SÓ (25/12, Codex #1892). A leitura do dia, a dos dias que faltam e a de hoje e ontem batem na mesma porta: se uma delas falhou
   (429, sem permissão, fora do ar), as que o sistema ou um clique começariam em seguida esperam RECUSA_MS. Fica no disco: o deploy não a esquece. */
const RECUSA_MS = 15 * 60000, ARQ_RECUSA = 'recusa.json';
function recusa(CACHE_DIR) { try { const d = JSON.parse(fs.readFileSync(path.join(CACHE_DIR, PASTA, ARQ_RECUSA), 'utf8')); return d && Date.parse(d.em) > 0 ? d : null; } catch (e) { return null; } }
function recusaRecente(CACHE_DIR, agora) { const d = recusa(CACHE_DIR), n = d ? (typeof agora === 'number' ? agora : Date.now()) - Date.parse(d.em) : -1; return n >= 0 && n < RECUSA_MS ? d : null; }
function _recusou(CACHE_DIR, em, e, dia) {
  try { const a = path.join(CACHE_DIR, PASTA, ARQ_RECUSA); fs.mkdirSync(path.dirname(a), { recursive: true }); fs.writeFileSync(a + '.tmp', JSON.stringify({ em: new Date(em).toISOString(), dia, erro: String((e && e.message) || e).slice(0, 160) })); fs.renameSync(a + '.tmp', a); } catch (e2) { /* sem disco: o erro de quem lia já diz */ }
}
function _semRecusa(CACHE_DIR) { try { fs.unlinkSync(path.join(CACHE_DIR, PASTA, ARQ_RECUSA)); } catch (e) { /* não havia */ } }

/* 25/12 — OS DIAS QUE FALTAM (o dono, vendo "Só 32 de 90 dias foram lidos": "Pq nao le o resto tudo?"). A API guarda 90 dias, e o mais velho se perde a
   cada dia que passa: por isso do mais ANTIGO pro mais novo. As regras são as do período: um dia por vez, com pausa, e para no 1º erro. O dia que
   tinha falhado é tentado de novo, por último (uma vez por rodada). A madrugada faz POR_NOITE; o botão da aba Ads, até POR_CLIQUE. */
const POR_NOITE = 10, POR_CLIQUE = 90;
const _completando = new Map();   /* pasta → { feitos, total } */
const completando = (CACHE_DIR) => _completando.get(path.resolve(CACHE_DIR)) || null;
function diasQueFaltam(CACHE_DIR, agora) {
  const t = typeof agora === 'number' ? agora : Date.now(), l = [], ate = _diaMenos(t, 3);   /* (o de anteontem é o da madrugada) */
  for (let n = L.JANELA_DIAS; n >= 3; n--) { const d = _diaMenos(t, n); if (d <= ate && L.diaLegivel(d, t) && !fs.existsSync(path.join(CACHE_DIR, PASTA, d + '.json'))) l.push(d); }
  /* o que já falhou vai pro fim: um dia que nunca volta não pode segurar os outros */
  const falhou = (d) => (fs.existsSync(path.join(CACHE_DIR, PASTA, d + '.tentativa.json')) ? 1 : 0);
  return l.map((d) => [falhou(d), d]).sort((a, b) => a[0] - b[0]).map((a) => a[1]);
}
/** o: os de coletarDia + { max }. → { lidos, faltam, falhou: { dia, erro } | null } | { rodando: true } */
async function completar(o) {
  const chave = path.resolve(o.CACHE_DIR), dorme = typeof o.dorme === 'function' ? o.dorme : (ms) => new Promise((r) => setTimeout(r, ms));
  if (_completando.has(chave)) return { rodando: true };
  const faltam = diasQueFaltam(o.CACHE_DIR, o.agora), fila = faltam.slice(0, o.max || POR_NOITE), r = { lidos: 0, faltam: faltam.length, falhou: null }, st = { feitos: 0, total: fila.length };
  if (!fila.length) return r;
  if (recusaRecente(o.CACHE_DIR, o.agora)) return Object.assign(r, { recusado: true });
  _completando.set(chave, st); _semRecusa(o.CACHE_DIR);
  try {
    for (const dia of fila) {
      if (st.feitos) await dorme(PAUSA_MS);
      try { await coletarDia(Object.assign({}, o, { dia, refazer: true })); } catch (e) { r.falhou = { dia, erro: String((e && e.message) || e).slice(0, 300) }; break; }
      r.lidos++; r.faltam--; st.feitos++;
    }
  } finally { _completando.delete(chave); }
  return r;
}
function textoCompletar(r) {
  if (r.rodando) return 'já está lendo';
  if (r.recusado) return 'PULADO: o Mercado Livre recusou uma leitura de Ads há pouco; faltam ' + r.faltam;
  if (r.falhou) throw new Error('parou no dia ' + r.falhou.dia + ' (' + r.falhou.erro + '), depois de ' + r.lidos + ' lido(s); faltam ' + r.faltam);
  return r.lidos ? r.lidos + ' dia(s) lido(s), faltam ' + r.faltam : 'nenhum dia faltando';
}

/* 25/12 — HOJE E ONTEM (o dono: "Cria também, hoje, ontem, 3 dias"). A foto do dia só sai 2 dias depois, com o número fechado; aqui vai o PARCIAL de
   agora, só das campanhas (uma chamada por dia e a do anunciante), quando alguém abre um desses períodos. Fica à parte (`parciais.json`): nunca vira a
   foto do dia. De novo só depois de PARCIAL_MS, ou de RECUSA_MS se o ML recusou. */
const _horaSP = (t) => new Date(t).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
const PARCIAL_MS = RECUSA_MS, ARQ_PARCIAL = 'parciais.json';
function lerParciaisGuardados(CACHE_DIR) { try { const d = JSON.parse(fs.readFileSync(path.join(CACHE_DIR, PASTA, ARQ_PARCIAL), 'utf8')); return d && d.dias && typeof d.dias === 'object' ? d.dias : {}; } catch (e) { return {}; } }
const _parcial = new Map();
async function lerParciais(o) {
  const empresa = o.empresa ? EMPRESAS.canonico(String(o.empresa)) : null, agora = typeof o.agora === 'number' ? o.agora : Date.now(), chave = path.resolve(o.CACHE_DIR);
  if (!empresa || !L.leituraRealAutorizada(empresa)) throw new Error('a leitura de Ads não está liberada pra esta empresa');
  const g = lerParciaisGuardados(o.CACHE_DIR), dias = [_diaMenos(agora, 1), _diaSP(agora)], novo = (d) => g[d] && agora - Date.parse(g[d].lido_em) < PARCIAL_MS;
  if (dias.every(novo)) return { lido: false };
  if (_parcial.has(chave)) return _parcial.get(chave);   /* (dois abriram juntos: uma leitura só) */
  const t = recusaRecente(o.CACHE_DIR, agora); if (t) throw new Error(t.erro + '; tenta de novo sozinho ao abrir depois das ' + _horaSP(Date.parse(t.em) + RECUSA_MS));
  const arq = path.join(o.CACHE_DIR, PASTA, ARQ_PARCIAL), grava = (x) => { fs.mkdirSync(path.dirname(arq), { recursive: true }); fs.writeFileSync(arq + '.tmp', JSON.stringify(x)); fs.renameSync(arq + '.tmp', arq); };
  const p = (async () => {
    const base = { empresa, site: 'MLB', modo: 'real', transporte: o.transporte || transporteML({ garantirTokenML: o.garantirTokenML, fetch: o.fetch, dorme: o.dorme }), agora };
    const a = await L.criar(base).anunciante(), cli = L.criar(Object.assign({}, base, { advertiser_id: a.advertiser_id })), out = {};
    for (const dia of dias) out[dia] = { dia, lido_em: new Date(agora).toISOString(), campanhas: (await cli.campanhas({ date_from: dia, date_to: dia })).map((c) => Object.assign(L.linhaDaCampanha(c), { metricas: _metricas(c.metrics) })) };
    grava({ dias: out }); _semRecusa(o.CACHE_DIR);
    return { lido: true };
  })().catch((e) => { _recusou(o.CACHE_DIR, agora, e, null); throw e; });
  _parcial.set(chave, p);
  try { return await p; } finally { _parcial.delete(chave); }
}

/** O texto do resultado do período (pra rota). */
function textoPeriodo(r) {
  return r.lidos.length + ' dia(s) lido(s)' + (r.ja_tinha.length ? ', ' + r.ja_tinha.length + ' já lido(s) ou tentado(s) antes' : '')
    + (r.falhou ? ' · PAROU em ' + r.falhou.dia + ' (' + r.falhou.erro + ')' + (r.nao_lidos.length ? ' — ' + r.nao_lidos.length + ' dia(s) não lido(s)' : '') : '');
}

/**
 * O que já foi lido (pra rota do admin — nada vai ao ML): a última foto (resumida) e a última tentativa anotada.
 * Nunca devolve token: a foto não tem, e a anotação só guarda o dia, o início e o erro.
 */
function estado(CACHE_DIR) {
  const dir = path.join(CACHE_DIR || '', PASTA);
  let nomes = [];
  try { nomes = fs.readdirSync(dir); } catch (e) { return { foto: null, tentativa: null }; }
  const ler = (f) => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { return null; } };
  const fotos = nomes.filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
  const tents = nomes.filter((f) => /^\d{4}-\d{2}-\d{2}\.tentativa\.json$/.test(f));
  const f = fotos.length ? ler(fotos[fotos.length - 1]) : null;
  /* 23/12: a tentativa MAIS RECENTE é a de início mais novo, não a do dia mais novo (com `&dia=`, lê-se um dia mais antigo
     depois) — a tela mostrava a de 21/12 depois da de 20/12 */
  const t = tents.map(ler).filter((x) => x && typeof x.inicio === 'string').sort((a, b) => (a.inicio < b.inicio ? -1 : a.inicio > b.inicio ? 1 : 0)).pop() || null;
  /* 23/12: com o período lido, um resumo por dia guardado (gasto, receita Ads, cliques) — sem dado não vira zero */
  const soma = (cs, k) => (cs.length && cs.every((c) => c && c.metricas && typeof c.metricas[k] === 'number') ? Math.round(cs.reduce((t, c) => t + c.metricas[k], 0) * 100) / 100 : null);
  const por_dia = fotos.map((nome) => { const x = ler(nome); const cs = (x && x.campanhas) || []; return { dia: nome.slice(0, 10), campanhas: cs.length, gasto: soma(cs, 'cost'), receita_ads: soma(cs, 'total_amount'), cliques: soma(cs, 'clicks') }; });
  return {
    fotos_guardadas: fotos.length,
    por_dia,
    foto: f ? { dia: f.dia, lido_em: f.lido_em, campanhas: (f.campanhas || []).map((c) => ({ campanha: c.campanha, nome: c.nome, status: c.status, orcamento_dia: c.orcamento_dia, metricas: c.metricas })), grupos: (f.grupos || []).length, chamadas: f.chamadas } : null,
    tentativa: t ? { dia: t.dia, inicio: t.inicio, erro: t.erro } : null,
  };
}

module.exports = { formato: _formato, disse, anotarRecusa: _recusou, recusa, recusaRecente, RECUSA_MS, completar, completando, diasQueFaltam, textoCompletar, lerParciais, lerParciaisGuardados, POR_NOITE, POR_CLIQUE, PARCIAL_MS, coletarDia, lerPeriodo, textoPeriodo, fotoDaMadrugada, transporteML, podar, estado, PASTA, RETENCAO_DIAS, TETO_CHAMADAS };
