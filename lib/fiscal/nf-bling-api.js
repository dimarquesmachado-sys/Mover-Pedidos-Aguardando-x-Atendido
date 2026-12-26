'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   CLIENTE DA API DE NF DO BLING — código único das empresas (13/09/2026).

   Passo 2.2 do plano multiloja. A classificação das diferenças (a receita manda
   fazer isso ANTES de extrair) mostrou o que separava as três cópias de 340 linhas:

     • 54 a 58 linhas de RÓTULO — o prefixo do log e o nome dentro da mensagem de
       erro ("API Bling NF AMB (...)"). Nada de comportamento.
     • 8 linhas de PREFIXO DE ENV (AMB_/GOOD_/GIRASSOL_).
     • 2 valores de CONFIGURAÇÃO real: o nome do intermediador na NF-e (AMBTOTAL,
       GIMPO...) e a pasta do cache de IE, que precisa ser separada por empresa —
       misturar cache de Inscrição Estadual entre CNPJs seria erro fiscal, não de
       organização.

   Nenhuma regra de negócio divergia. As três exportam o mesmo conjunto de dez
   funções, conferido antes de mover.
   ──────────────────────────────────────────────────────────────────────────── */

function criarNfBlingApi(cfg) {
  for (const nome of ['rotulo', 'nfTokenManager', 'envPausa', 'intermediadorCnpj', 'intermediadorNome', 'pastaCacheIE']) {
    if (!cfg || cfg[nome] == null) throw new Error('lib/fiscal/nf-bling-api: falta ' + nome);
  }
  const { rotulo } = cfg;

  // ──────────────────────────────────────────────────────────────────────
  // API Bling NF da AMBTotal (Corrigir-NFs)
  // ──────────────────────────────────────────────────────────────────────

  const fetch = require('node-fetch');
  const _porteiro = require('./porteiro-fiscal').criarPorteiroFiscal(rotulo);   // 13/10: vez no porteiro (operacao)
  const { aplicarCorrecaoCidade, fallbackPorCEP } = require('../correcoesCidades')  /* 13/09: o arquivo saiu de <empresa>/ pra lib/fiscal/, então o caminho relativo encurtou — o boot pegou na hora */;
  const _cepResolver = require('../cepResolver');

  const BLING_API = 'https://api.bling.com.br/Api/v3';
  const PAUSA_MS = parseInt(process.env[cfg.envPausa] || '700');
  const SINTEGRA_TOKEN = process.env.SINTEGRA_TOKEN || '';
  const NF_INTERMEDIADOR_CNPJ = process.env[cfg.envIntermediadorCnpj] || cfg.intermediadorCnpj;
  const NF_INTERMEDIADOR_NOME = process.env[cfg.envIntermediadorNome] || cfg.intermediadorNome;
  // Janela de dias pra trás na busca de NFs a corrigir (padrão 7 dias)
  const NF_JANELA_DIAS = parseInt(process.env.NF_JANELA_DIAS || '7');

  // ── Cache de IE em disco (evita queimar créditos do SintegraWS/CNPJá) ──
  // PROBLEMA que isto resolve: o cron de corrigir-NFs roda a cada 5 min; sem
  // cache, cada ciclo re-consulta a IE do mesmo CNPJ. Uma NF de PJ presa por
  // 1 dia gerava ~288 consultas. Em 1-2/jun isso queimou todos os créditos.
  // Agora: consulta 1x, guarda em disco (inclusive resultado NEGATIVO), e nos
  // próximos ciclos lê do cache. TTL configurável (padrão 7 dias).
  const fs = require('fs');
  const path = require('path');
  const IE_CACHE_TTL_MS = parseInt(process.env.IE_CACHE_TTL_DIAS || '7') * 24 * 60 * 60 * 1000;
  // Resultado NEGATIVO (sem IE) expira mais rápido: empresa nova pode ganhar IE
  // nas bases a qualquer momento (caso Ronin). 24h ainda corta o loop (288/dia -> 1/dia).
  const IE_CACHE_NEG_TTL_MS = parseInt(process.env.IE_CACHE_NEG_HORAS || '24') * 60 * 60 * 1000;
  /* 22/12 (Codex A067) — PANE NÃO É AUSÊNCIA. HTTP fora do ar, rede caída e corpo de erro viravam o mesmo "sem IE" e ficavam
     24 h no cache, mesmo com o serviço voltando em minutos. Agora a fonte que NÃO RESPONDEU devolve `_PANE`; sem resposta
     conclusiva, a consulta é refeita depois de um intervalo CURTO, e no máximo IE_PANE_MAX vezes seguidas — depois disso vale
     o negativo longo de sempre, que é o que protege os créditos pagos do SintegraWS. */
  const _PANE = Object.freeze({ pane: true });
  const _num = (v, padrao, min) => { const n = Number(v); return (v !== undefined && v !== '' && isFinite(n) && n >= min) ? n : padrao; };
  const IE_PANE_TTL_MS = _num(process.env.IE_PANE_MIN, 30, 1) * 60 * 1000;
  const IE_PANE_MAX = Math.floor(_num(process.env.IE_PANE_MAX, 4, 0));
  const IE_CACHE_DIR = process.env.IE_CACHE_DIR || cfg.pastaCacheIE;
  const IE_CACHE_FILE = path.join(IE_CACHE_DIR, 'ie-cache.json');

  function _carregarIECache() {
  try {
    if (fs.existsSync(IE_CACHE_FILE)) return JSON.parse(fs.readFileSync(IE_CACHE_FILE, 'utf8'));
  } catch (e) { console.error(`[${rotulo} nfBlingApi] Erro lendo ie-cache:`, e.message); }
  return {};
  }
  function _salvarIECache(cache) {
  try {
    if (!fs.existsSync(IE_CACHE_DIR)) fs.mkdirSync(IE_CACHE_DIR, { recursive: true });
    require('../escrita-atomica').gravarAtomico(IE_CACHE_FILE, JSON.stringify(cache));   /* 14/10 (6.7) */
  } catch (e) { console.error(`[${rotulo} nfBlingApi] Erro salvando ie-cache:`, e.message); }
  }

  let _ultimaReqNF = 0;
  function sleepNF(ms) { return new Promise(r => setTimeout(r, ms)); }

  async function esperarSlotNF(minMs) {
  const agora = Date.now();
  const espera = Math.max(0, _ultimaReqNF + minMs - agora);
  if (espera > 0) await sleepNF(espera);
  _ultimaReqNF = Date.now();
  }

  /* 15/11 (auditoria do Codex, P2 nº 6): as LEITURAS da correção de NF (lista por situação, detalhe da nota, contato) não
     tinham prazo — o Bling aceitando a conexão e não respondendo (ou um corpo que não termina de chegar) prendia o
     `corrigirNFs` com a trava `_rodandoNF` ligada, e nenhuma rodada seguinte entrava. Agora cada tentativa tem um prazo que
     cobre conexão E corpo (o corpo é lido aqui, com o relógio ainda armado); estourou = erro de rede desta tentativa,
     contado em `prazosEstourados` (o fluxo mostra no estado) e tentado de novo como qualquer queda de rede. */
  const PRAZO_LEITURA_NF_MS = parseInt(process.env[cfg.envPrazoLeitura || 'NF_PRAZO_LEITURA_MS'] || '', 10) > 0 ? parseInt(process.env[cfg.envPrazoLeitura || 'NF_PRAZO_LEITURA_MS'], 10) : 30000;
  let _prazosEstourados = 0;
  /* 22/12 (Codex A077) — UMA chamada com o prazo cobrindo a conexão E o corpo, QUALQUER que seja o status. Antes o relógio só
     cobria o corpo do 2xx: um 500 com cabeçalho e corpo que nunca termina era lido depois do relógio desarmado, e a rodada
     ficava presa com a trava ligada. As escritas (salvar/enviar a nota) e as consultas de inscrição nem prazo tinham. A
     resposta volta com o corpo já lido (text()/json() não vão mais à rede). */
  async function _fetchComPrazo(url, options) {
  const ac = new AbortController();
  const tm = setTimeout(() => { try { ac.abort(); } catch (e) {} }, PRAZO_LEITURA_NF_MS);
  try {
    const r = await fetch(url, Object.assign({}, options, { signal: ac.signal }));
    const txt = await r.text();
    return { ok: r.ok, status: r.status, headers: r.headers, text: async () => txt, json: async () => JSON.parse(txt) };
  } catch (e) {
    if (ac.signal.aborted) { _prazosEstourados++; throw Object.assign(new Error(`sem resposta completa em ${Math.round(PRAZO_LEITURA_NF_MS / 1000)} s (conexão ou corpo)`), { semResposta: true }); }
    throw e;
  } finally { clearTimeout(tm); }
  }
  /* a ESCRITA que não voltou (prazo ou rede) tem resultado INCERTO: o Bling pode ter gravado/enviado. O erro sai marcado
     (`incerto`, `operacao`) pra quem chamou não tratar como "não fez" e reenviar em seguida. */
  async function _escreverNF(operacao, idNF, url, options) {
  try { return await _porteiro.chamar(() => _fetchComPrazo(url, options)); }   // 13/10: vez no porteiro
  catch (e) {
    console.error(`[${rotulo} nfBlingApi] ${operacao} NF=${idNF} sem confirmação:`, e.message);
    throw Object.assign(new Error(`API Bling NF ${rotulo} (${operacao} NF=${idNF}) sem confirmação: ${e.message}`), { incerto: true, operacao });
  }
  }
  async function fetchComRetryNF(url, options, ctx, tentativas = 4) {
  let ultimoErro = null;
  for (let t = 1; t <= tentativas; t++) {
    await esperarSlotNF(options.method === 'GET' || !options.method ? 300 : PAUSA_MS);
    const _ficha = await _porteiro.vez();   // 13/10
    let resp;
    try {
      resp = await _fetchComPrazo(url, options);   /* o corpo (também o de erro) dentro do prazo */
    } catch (e) {
      ultimoErro = e;
      console.error(`[${rotulo} nfBlingApi] Erro de rede em ${ctx} (tentativa ${t}/${tentativas}):`, ultimoErro.message);
      if (t === tentativas) throw new Error(`API Bling NF ${rotulo} (${ctx}) erro de rede: ${ultimoErro.message}`);
      await sleepNF(1000 * t);
      continue;
    }
    if (resp.status >= 200 && resp.status < 300) { _porteiro.ok(_ficha); return resp; }
    if (resp.status === 401) throw Object.assign(new Error('TOKEN_EXPIRADO'), { code: 401 });
    if (resp.status === 429) {
      _porteiro.aviso429(_ficha, resp);
      console.warn(`[${rotulo} nfBlingApi] HTTP 429 em ${ctx} (tentativa ${t}/${tentativas}) — aguardando`);
      if (t === tentativas) throw new Error(`API Bling NF ${rotulo} (${ctx}) HTTP 429 após ${tentativas} tentativas`);
      await sleepNF(2000 * t);
      continue;
    }
    const txt = await resp.text();
    console.error(`[${rotulo} nfBlingApi] HTTP ${resp.status} em ${ctx}:`, txt.slice(0, 300));
    if (t === tentativas) throw new Error(`API Bling NF ${rotulo} (${ctx}) HTTP ${resp.status}`);
    await sleepNF(1000 * t);
  }
  throw new Error(`API Bling NF ${rotulo} (${ctx}) falhou após ${tentativas} tentativas${ultimoErro ? ': ' + ultimoErro.message : ''}`);
  }

  /* 15/10 — CÓDIGOS DE SITUAÇÃO DA NOTA NO BLING (API v3): 1 pendente · 2 cancelada · 4 rejeitada ·
     5 AUTORIZADA · 9 denegada · 10 consulta situação. Este fluxo nasceu achando que 5 era "denegada" e
     2 "autorizada" — o próprio F3 (nfe-ml-fluxo) lista as AUTORIZADAS com situacao=5, e o caso real de
     15/10 confirmou: a série 2 emitida pelo ML voltou com situacao 5. Resultado: a cada 5 min o fluxo
     puxava até 100 notas AUTORIZADAS como candidatas a "correção". Agora: pendente, rejeitada e denegada. */
  // Janela configurável via NF_JANELA_DIAS (padrão 7 dias)
  /* 05/11 (auditoria do Codex no SHA 208fdb7d, achado F08): as duas buscas abaixo pediam SÓ a 1ª página (100 NFs) de
     cada situação e filtravam a data na mão. Com mais de 100 NFs numa situação (pendentes acumuladas, ou a lista vindo da
     mais antiga pra mais nova), as da página 2 em diante — justamente as recentes — nunca eram vistas: a correção não
     corrigia e o robô de consulta não consultava. Agora: o filtro de data vai NO PRÓPRIO BLING (dataEmissaoInicial/Final,
     como a busca das autorizadas do F3) e a busca percorre as páginas até vir uma incompleta, com teto (e aviso no log
     se bater no teto). O filtro de data local continua, por garantia. */
  const MAX_PAGINAS_NF_CORRIGIR = parseInt(process.env.NF_CORRIGIR_MAX_PAGINAS || '10');
  async function _listarNFsDaJanela(token, sit, ctx) {
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    const ini = new Date(hoje); ini.setDate(ini.getDate() - NF_JANELA_DIAS);
    /* 12-13/11 (MEDIDO no Bling de verdade, Girassol): uma data SEM HORA no filtro é completada com a hora do momento da
       consulta. "ontem até hoje" trouxe 61 notas de hoje; "hoje até hoje" e "hoje até amanhã" vieram vazias com as mesmas
       notas existindo — ou seja, o que corta é a data INICIAL igual a hoje, não a final. Esta busca começa NF_JANELA_DIAS
       atrás, então sempre enxergou o dia; a data final em AMANHÃ é só margem (cobre também a virada do dia entre o
       relógio do servidor, em UTC, e o do Bling). O filtro local abaixo (limite inferior) continua igual. */
    const fimJanela = new Date(hoje); fimJanela.setDate(fimJanela.getDate() + 1);
    const fmt = (d) => d.toISOString().split('T')[0];
    const dataLimite = new Date(Date.now() - NF_JANELA_DIAS * 24*60*60*1000);
    const todas = [];
    let truncado = true;
    for (let pag = 1; pag <= MAX_PAGINAS_NF_CORRIGIR; pag++) {
      const url = `${BLING_API}/nfe?situacao=${sit}&dataEmissaoInicial=${fmt(ini)}&dataEmissaoFinal=${fmt(fimJanela)}&limite=100&pagina=${pag}`;
      const resp = await fetchComRetryNF(url, { headers: { Authorization: `Bearer ${token}` } }, `${ctx} pag=${pag}`);
      const data = await resp.json();
      /* 22/12 (Codex A078): resposta 200 SEM a coleção não é "página vazia" — a lista ficaria incompleta sem ninguém saber
         (e a vigia baixaria aviso por conta dela). A leitura falha; quem chama trata como "não sei". */
      if (!data || !Array.isArray(data.data)) throw new Error(`API Bling NF ${rotulo} (${ctx} pag=${pag}) resposta sem a lista de notas`);
      const lista = data.data;
      for (const nf of lista) {
        const dataEmissao = new Date(nf.dataEmissao || nf.data);
        if (!(dataEmissao < dataLimite)) todas.push(nf);   /* data inválida não descarta (o Bling já filtrou a janela) */
      }
      if (lista.length < 100) { truncado = false; break; }
    }
    if (truncado) console.warn(`[${rotulo} nfBlingApi] ${ctx}: parou no teto de ${MAX_PAGINAS_NF_CORRIGIR} páginas (${todas.length} NFs) -- pode haver NF da janela fora da busca (env NF_CORRIGIR_MAX_PAGINAS)`);
    return todas;
  }

  /* 12/11 — "ESTA nota está em Consultar situação?" pela DATA DE EMISSÃO DELA (Codex #854). A lista da janela acima só cobre
     os últimos NF_JANELA_DIAS dias e tem teto de páginas: a ausência de uma nota nela não prova nada sobre nota mais
     antiga. Aqui a busca é o filtro situacao=10 SÓ no dia de emissão da nota, página por página até achar ou acabar.
     Devolve true (está), false (o dia foi lido inteiro e ela não está) ou null (não deu pra saber: sem a data, ou bateu
     no teto de páginas sem terminar) — "não sei" nunca vira "não está". */
  async function nfEstaEmConsulta(token, idNF, dataEmissao) {
    const dia = String(dataEmissao || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return null;
    /* A janela vai FOLGADA — da véspera até dois dias depois do dia de emissão — e quem decide é o id. Medido em 12/11 (notas
       130428 e 130431 da Girassol, emitidas em 11/11 às 21h): com inicial = final = 11/11 o Bling NÃO as devolveu, porque
       completa a data sem hora com a hora da consulta (a nota das 21:35 ficava "depois do fim"). Com a véspera no começo e
       dois dias no fim, o dia da nota fica inteiro dentro a qualquer hora que a consulta rode. */
    const meio = new Date(dia + 'T12:00:00Z'), fmtD = (d) => d.toISOString().slice(0, 10);
    if (isNaN(meio.getTime())) return null;   /* data impossível (0000-00-00…): não dá pra saber */
    const ini = fmtD(new Date(meio.getTime() - 86400000));
    const fim = fmtD(new Date(meio.getTime() + 2 * 86400000));
    for (let pag = 1; pag <= MAX_PAGINAS_NF_CORRIGIR; pag++) {
      const url = `${BLING_API}/nfe?situacao=10&dataEmissaoInicial=${ini}&dataEmissaoFinal=${fim}&limite=100&pagina=${pag}`;
      const resp = await fetchComRetryNF(url, { headers: { Authorization: `Bearer ${token}` } }, `nota ${idNF} em Consulta situação? ${ini}..${fim} pag=${pag}`);
      const data = await resp.json();
      if (!data || !Array.isArray(data.data)) return null;   /* 22/12 (A078): página sem a coleção não prova que a nota saiu — não dá pra saber */
      const lista = data.data;
      if (lista.some((nf) => nf && String(nf.id) === String(idNF))) return true;
      if (lista.length < 100) return false;
    }
    return null;
  }

  async function getNFsParaCorrigir(token) {
  const situacoes = [1, 4, 9];
  let todas = [];
  for (const sit of situacoes) {
    todas = todas.concat(await _listarNFsDaJanela(token, sit, `listar NFs situacao=${sit}`));
  }
  console.log(`[${rotulo} nfBlingApi] getNFsParaCorrigir: ${todas.length} NFs nos últimos ${NF_JANELA_DIAS}d`);
  return todas;
  }


  // Lista NFs em "Consultar situação" (situacao=10) na janela -- usada pelo robô local
  // que dispara a consulta de recibo na UI interna do Bling (getEnvelopeSituacao).
  async function getNFsSituacaoConsulta(token) {
  const recentes = await _listarNFsDaJanela(token, 10, 'listar NFs situacao=10 (Consulta situação)');
  console.log(`[${rotulo} nfBlingApi] getNFsSituacaoConsulta: ${recentes.length} NFs em Consulta situação (sit=10) nos últimos ${NF_JANELA_DIAS}d`);
  return recentes;
  }

  async function getNFDetalhe(token, idNF) {
  const url = `${BLING_API}/nfe/${idNF}`;
  const resp = await fetchComRetryNF(
    url,
    { headers: { Authorization: `Bearer ${token}` } },
    `detalhe NF=${idNF}`
  );
  const data = await resp.json();
  return data.data || null;
  }

  /* 25/12/2026 (auditoria do Codex A065) — CORRIGIR UM ENDEREÇO NÃO MEXE NO RESTO DA NOTA. O salvar punha o intermediador do Mercado
     Livre em TODA nota (a busca de pendentes traz todos os canais) e esvaziava as parcelas. Agora a nota volta como veio:
       · intermediador da nota fica o dela; o da empresa só COMPLETA a nota de venda do ML que veio sem (`op.vendaDoML`, quem sabe o
         canal é o fluxo). Nota de outro canal, ou sem intermediador, não ganha um;
       · as parcelas são as da nota (o formato lido é o que o Bling aceita ao gravar: o conserto por endereço já cria nota assim). */
  function _corpoDaNF(detalhe, op) {
    const corpo = { ...detalhe, parcelas: Array.isArray(detalhe.parcelas) ? detalhe.parcelas : [] };
    const dela = (detalhe.intermediador && typeof detalhe.intermediador === 'object') ? detalhe.intermediador : {};
    const cnpj = String(dela.cnpj || '').replace(/\D/g, ''), padrao = String(NF_INTERMEDIADOR_CNPJ).replace(/\D/g, '');
    if (op && op.vendaDoML === true && (!cnpj || (cnpj === padrao && !String(dela.nomeUsuario || '').trim()))) corpo.intermediador = { cnpj: NF_INTERMEDIADOR_CNPJ, nomeUsuario: NF_INTERMEDIADOR_NOME };
    return corpo;
  }

  async function salvarNF(token, idNF, detalhe, op) {
  const payload = _corpoDaNF(detalhe, op);
  const url = `${BLING_API}/nfe/${idNF}`;
  const body = JSON.stringify(payload);
  const resp = await _escreverNF('salvar', idNF, url, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(body)
    },
    body
  });
  /* o Bling RECUSOU por causa das parcelas (nada foi gravado): vai sem elas, como sempre foi até aqui — a nota do galpão não para por isso */
  if ((resp.status === 400 || resp.status === 422) && payload.parcelas.length && /parcela/i.test(await resp.text())) {
    console.warn(`[${rotulo} nfBlingApi] NF ${idNF}: o Bling não aceitou as parcelas da própria nota — salvo sem elas:`, (await resp.text()).slice(0, 200));
    return salvarNF(token, idNF, { ...payload, parcelas: [] }, op);
  }
  if (resp.status >= 200 && resp.status < 300) {
    console.log(`[${rotulo} nfBlingApi] NF ${idNF} salva`);
    return;
  }
  if (resp.status === 401) throw Object.assign(new Error('TOKEN_EXPIRADO'), { code: 401 });
  const txt = await resp.text();
  console.error(`[${rotulo} nfBlingApi] HTTP ${resp.status} em salvar NF=${idNF}:`, txt.slice(0, 300));
  throw new Error(`API Bling NF ${rotulo} (salvar NF=${idNF}) HTTP ${resp.status}`);
  }

  async function enviarNF(token, idNF) {
  const url = `${BLING_API}/nfe/${idNF}/enviar`;
  const body = '{}';
  const resp = await _escreverNF('enviar', idNF, url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(body)
    },
    body
  });
  if (resp.status >= 200 && resp.status < 300) {
    console.log(`[${rotulo} nfBlingApi] NF ${idNF} enviada para SEFAZ`);
    return;
  }
  if (resp.status === 401) throw Object.assign(new Error('TOKEN_EXPIRADO'), { code: 401 });
  const txt = await resp.text();
  console.error(`[${rotulo} nfBlingApi] HTTP ${resp.status} em enviar NF=${idNF}:`, txt.slice(0, 300));
  throw new Error(`API Bling NF ${rotulo} (enviar NF=${idNF}) HTTP ${resp.status}`);
  }

  async function getContato(token, idContato) {
  const url = `${BLING_API}/contatos/${idContato}`;
  const resp = await fetchComRetryNF(
    url,
    { headers: { Authorization: `Bearer ${token}` } },
    `buscar contato=${idContato}`
  );
  const data = await resp.json();
  return data.data || null;
  }

  async function atualizarIEContato(token, idContato, contatoCompleto, ie, contribuinte) {
  const url = `${BLING_API}/contatos/${idContato}`;
  const payload = { ...contatoCompleto, ie, contribuinte };
  await fetchComRetryNF(
    url,
    {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    },
    `atualizar IE contato=${idContato}`
  );
  console.log(`[${rotulo} nfBlingApi] Contato ${idContato} IE="${ie}" contribuinte=${contribuinte}`);
  }

  // CEP -> cidade: cascata resiliente (varias fontes em hosts diversos + timeout +
  // fallback manual), compartilhada em lib/cepResolver.js. Substitui a antiga
  // ViaCEP->BrasilAPI, que ficou cega no datacenter (ViaCEP EHOSTUNREACH, BrasilAPI
  // v2 "Premature close"). Para adicionar/remover fonte: editar lib/cepResolver.js.
  async function getCidadePorCEP(cep) {
  return _cepResolver.getCidadePorCEP(cep, `[${rotulo} nfBlingApi]`);
  }

  // ── IE: fonte 1 = SintegraWS (tempo real, depende da SEFAZ) ──────────
  async function _ieViaSintegra(cnpjLimpo, uf) {
  if (!SINTEGRA_TOKEN) {
    console.log(`[${rotulo} nfBlingApi] SINTEGRA_TOKEN não configurado — pulando SintegraWS`);
    return null;
  }
  try {
    const url = `https://www.sintegraws.com.br/api/v1/execute-api.php?token=${SINTEGRA_TOKEN}&cnpj=${cnpjLimpo}&plugin=ST`;
    const resp = await _fetchComPrazo(url, {});   /* 22/12 (A077): com prazo — a fonte pendurada é pane, não trava a rodada */
    if (!resp.ok) { console.log(`[${rotulo} nfBlingApi] SintegraWS HTTP ${resp.status}`); return _PANE; }
    const data = await resp.json();
    console.log(`[${rotulo} nfBlingApi] SintegraWS CNPJ=${cnpjLimpo} UF=${uf}:`, JSON.stringify(data).slice(0, 200));
    /* corpo que não é um objeto, ou que o próprio serviço marca como erro (SEFAZ fora, sem crédito): não prova ausência */
    if (!data || typeof data !== 'object' || Array.isArray(data) || String(data.status || '').toUpperCase() === 'ERROR') return _PANE;
    /* 25/12 (Codex A064/A066): o que a fonte diz ser de OUTRO estado, ou fora de atividade, não serve. Campo ausente = como antes.
       Primeiro a lista por estado; a inscrição do topo da resposta só vale se a lista não fala deste estado (Codex #1931) */
    const mesmaUF = (x) => String(x.uf || '').trim().toUpperCase() === uf;
    const ativa = (x) => !/inativ|inapt|n[aã]o\s*habil|desabil|baixad|suspens|cancel|nul[ao]/i.test(String(x.situacao_ie || ''));
    const comoIE = (ie) => (ie === 'ISENTO' ? { ie: 'ISENTO', contribuinte: 2 } : { ie, contribuinte: 1 });
    const doEstado = (data.inscricoes_estaduais || []).filter((i) => i && mesmaUF(i) && i.inscricao_estadual);
    if (doEstado.length) {
      const boa = doEstado.find(ativa);
      if (boa) return comoIE(boa.inscricao_estadual);
      console.log(`[${rotulo} nfBlingApi] SintegraWS CNPJ=${cnpjLimpo}: inscrição da UF ${uf} fora de atividade — não usar`);
      return null;
    }
    if (data.inscricao_estadual) {
      if ((!data.uf || mesmaUF(data)) && ativa(data)) return comoIE(data.inscricao_estadual);
      console.log(`[${rotulo} nfBlingApi] SintegraWS CNPJ=${cnpjLimpo}: inscrição de outra UF ou fora de atividade — não usar`);
    }
    return null;
  } catch (e) {
    console.error(`[${rotulo} nfBlingApi] Erro SintegraWS:`, e.message);
    return _PANE;
  }
  }

  // ── IE: fonte 2 = CNPJá (base cacheada ~45d, NÃO depende da SEFAZ no ato) ──
  // Endpoint público: https://open.cnpja.com/office/{cnpj}
  // IE vem em registrations[]: { state: 'SP', number: '...', enabled: bool }
  async function _ieViaCNPJa(cnpjLimpo, uf) {
  try {
    const resp = await _fetchComPrazo(`https://open.cnpja.com/office/${cnpjLimpo}`, {   /* 22/12 (A077): com prazo */
      headers: { 'Accept': 'application/json' }
    });
    /* o 404 é a resposta da base pra CNPJ que ela não tem (ausência); qualquer outro HTTP é pane */
    if (!resp.ok) { console.log(`[${rotulo} nfBlingApi] CNPJá HTTP ${resp.status}`); return resp.status === 404 ? null : _PANE; }
    const data = await resp.json();
    if (!data || typeof data !== 'object' || Array.isArray(data)) return _PANE;
    const regs = Array.isArray(data.registrations) ? data.registrations : [];
    if (regs.length === 0) {
      console.log(`[${rotulo} nfBlingApi] CNPJá CNPJ=${cnpjLimpo}: sem registrations (IE)`);
      return null;
    }
    // SÓ aceita IE da UF do destinatário — IE de outra UF gravada no
    // contato causaria rejeição SEFAZ ("IE não vinculada à UF"), pior que nada.
    /* 25/12 (Codex A066): e SÓ a habilitada. Sem nenhuma ativa, valia a primeira do estado — desabilitada virava "contribuinte" no
       cadastro e na nota. Agora é como não ter: a outra fonte (tempo real) decide, e na dúvida o que está na nota fica. */
    const reg = regs.find(r => r.state === uf && r.enabled === true);
    if (!reg && regs.some(r => r.state === uf)) {
      console.log(`[${rotulo} nfBlingApi] CNPJá CNPJ=${cnpjLimpo}: inscrição da UF ${uf} sem atividade confirmada — não usar`);
      return null;
    }
    if (!reg) {
      console.log(`[${rotulo} nfBlingApi] CNPJá CNPJ=${cnpjLimpo}: tem IE mas nenhuma na UF ${uf} — não usar`);
      return null;
    }
    if (!reg.number) {
      console.log(`[${rotulo} nfBlingApi] CNPJá CNPJ=${cnpjLimpo} UF=${uf}: registration sem number`);
      return null;
    }
    const ieLimpa = String(reg.number).replace(/\D/g, '');
    console.log(`[${rotulo} nfBlingApi] CNPJá CNPJ=${cnpjLimpo} UF=${uf} -> IE=${ieLimpa} (state=${reg.state} enabled=${reg.enabled})`);
    if (!ieLimpa) return null;
    return { ie: ieLimpa, contribuinte: 1 };
  } catch (e) {
    console.error(`[${rotulo} nfBlingApi] Erro CNPJá:`, e.message);
    return _PANE;
  }
  }

  // Cascata de IE: CNPJá (grátis, base cacheada ~45d) -> SintegraWS (PAGO,
  // tempo real via SEFAZ). Grátis primeiro pra economizar créditos; o Sintegra
  // é o último recurso (e também falha quando a SEFAZ do estado está fora).
  async function getIEPorCNPJ(cnpj, uf) {
  const cnpjLimpo = String(cnpj).replace(/\D/g, '');
  if (cnpjLimpo.length !== 14) return null;

  const chave = `${cnpjLimpo}|${uf}`;
  const cache = _carregarIECache();
  const hit = cache[chave];
  const ttl = (hit && hit.resultado) ? IE_CACHE_TTL_MS : ((hit && hit.pane) ? IE_PANE_TTL_MS : IE_CACHE_NEG_TTL_MS);
  if (hit && (Date.now() - hit.ts) < ttl) {
    // resultado pode ser objeto {ie,...} ou null (negativo cacheado)
    if (hit.resultado) {
      console.log(`[${rotulo} nfBlingApi] IE do cache: ${chave} -> ${hit.resultado.ie}`);
    } else if (hit.pane) {
      console.log(`[${rotulo} nfBlingApi] IE do cache: ${chave} -> a consulta não respondeu (${hit.pane}ª vez); tento de novo depois do intervalo`);
    } else {
      console.log(`[${rotulo} nfBlingApi] IE do cache: ${chave} -> sem IE (negativo, não reconsulta)`);
    }
    return hit.resultado;
  }

  // Não está no cache (ou expirou): consulta a cascata
  // ORDEM: CNPJá primeiro (GRÁTIS, base cacheada) -> SintegraWS por último (PAGO,
  // tempo real). O Sintegra só é acionado quando a CNPJá não tem a IE da UF.
  let resultado = await _ieViaCNPJa(cnpjLimpo, uf);
  let pane = resultado === _PANE;
  if (pane) resultado = null;
  if (!resultado) {
    console.log(`[${rotulo} nfBlingApi] IE não veio da CNPJá — tentando SintegraWS [PAGO] (CNPJ=${cnpjLimpo})`);
    const sint = await _ieViaSintegra(cnpjLimpo, uf);
    /* o SintegraWS (tempo real) decide quando responde: achou, ou respondeu sem IE (ausência). Sem ele configurado, vale o
       que a CNPJá disse; ele em pane deixa a consulta sem conclusão, mesmo com a CNPJá dizendo "não tenho". */
    if (sint === _PANE) pane = true;
    else if (sint) { resultado = sint; pane = false; }
    else if (SINTEGRA_TOKEN) pane = false;
  }

  // Grava no cache (inclusive negativo, pra não re-consultar e queimar crédito)
  const _vezes = (hit && hit.pane) ? hit.pane + 1 : 1;
  if (!resultado && pane && _vezes <= IE_PANE_MAX) {
    console.warn(`[${rotulo} nfBlingApi] IE ${chave}: a consulta não respondeu (${_vezes}ª de ${IE_PANE_MAX}) — não vale como "sem IE"; tento de novo em ${Math.round(IE_PANE_TTL_MS / 60000)} min`);
    cache[chave] = { ts: Date.now(), resultado: null, pane: _vezes };
  } else {
    if (!resultado && pane) console.warn(`[${rotulo} nfBlingApi] IE ${chave}: ${IE_PANE_MAX} consultas seguidas sem resposta — guardo como "sem IE" pelo prazo longo, pra não gastar crédito`);
    cache[chave] = { ts: Date.now(), resultado: resultado || null };
  }
  _salvarIECache(cache);

  return resultado || null;
  }

  /* 25/10: o intermediador desta empresa (o MESMO que vai na NF) — o importador do ML usa este, nunca um padrão de outra */
  const intermediador = () => ({ cnpj: NF_INTERMEDIADOR_CNPJ, nome: NF_INTERMEDIADOR_NOME });
  return {
    intermediador,
  sleepNF,
  getNFsParaCorrigir, getNFsSituacaoConsulta, nfEstaEmConsulta, getNFDetalhe, salvarNF, enviarNF,
  getContato, atualizarIEContato,
  getCidadePorCEP, getIEPorCNPJ,
  prazosEstourados: () => _prazosEstourados, PRAZO_LEITURA_NF_MS   /* 15/11 (Codex P2-6): o fluxo mostra no estado */
  };

}

module.exports = { criarNfBlingApi };
