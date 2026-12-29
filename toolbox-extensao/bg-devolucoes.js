// ============================================================
// GOOD Devoluções Bridge - background.js  (v1.4.3)
// ============================================================
// Roda como service worker da extensao.
// Recebe mensagens do content.js (vindas do painel admin).
//
// v1.3.0: executa DENTRO de uma aba real do Bling (chrome.scripting)
//         pra requisicao nascer identica a um clique manual.
// v1.3.1: nunca fica mudo - timeout interno diz em qual etapa travou.
// v1.3.2: acorda a aba do Bling antes (Edge congela abas paradas) e o
//         resultado volta por mensagem, sem depender do canal congelavel.
// v1.3.3: CASCATA DE CABECALHOS no obter-dados:
//         URL identica dava 404 pra gente e 200 pro Bling -> a diferenca
//         so pode ser os cabecalhos. Tenta com X-Requested-With (carimbo
//         que apps PHP exigem pra responder JSON) e, se existir, com o
//         token Bearer guardado na pagina. O modo vencedor e reusado
//         nos POSTs. Se tudo falhar, o erro lista cada tentativa.
// v1.4.0: ESPIAO DE CABECALHOS:
//         As capturas provaram: sem Authorization, e o segredo mora nos
//         cabecalhos que nao dava pra ver. Agora a extensao OBSERVA a
//         chamada obter-dados-devolucao feita pelo PROPRIO Bling (quando
//         Diego clica "Gerar devolucao" manual) via chrome.webRequest,
//         memoriza os cabecalhos exatos e usa OS MESMOS (modo "espelho").
//         Nossas chamadas levam o marcador X-GD-Bridge pra nao se
//         auto-capturar. Cracha fica memorizado na sessao do navegador.
// v1.4.1: CRACHA DESCOBERTO (capturado pelo Diego em 01/07/2026):
//         x-api-revision: 3.1.0
//         O Bling versiona a API interna por esse cabecalho; sem ele a
//         rota "nao existe" (404 RESOURCE_NOT_FOUND). Agora vai FIXO na
//         tentativa "revisao" (primeira da fila). O espiao segue como
//         plano B automatico caso o Bling mude a revisao no futuro.
//         POSTs xajax tambem ganham X-Requested-With (fiel ao jQuery).
//   REQUISITO: uma aba do www.bling.com.br aberta e logada.
//
// Fluxo COMPLETO de devolucao (roda na aba):
//   1. GET  /Api/v3/nfe/{idNF}/obter-dados-devolucao/{idLoja}
//   2. confere que a nota que respondeu e a pedida (2.1.65) e valida devolucaoExistente (anti-duplicata)
//   3. POST salvarNotaDevolucao  (monta XML com os IDs certos)
//   4. POST emitirNotaDevolucaoCertificadoArmazenado  (se emitir=true)
// ============================================================

// Cracha da API interna do Bling (descoberto por captura real).
// Se o Bling mudar a revisao um dia, o modo "espelho" (espiao) cobre
// automaticamente ate a gente atualizar este valor.
const BLING_API_REVISION = '3.1.0';

// v1.4.2: endereco do sistema pra extensao gravar o resultado SOZINHA
// (mesmo que o painel desista de esperar, nada se perde)
const API_SISTEMA = 'https://good-devolucoes-x-marketplaces-x-nfsbling.onrender.com';

// v1.5.0 (b297) - IDS FISCAIS VEM DO SERVIDOR, POR EMPRESA.
//
// Antes eram estes dois numeros cravados, com o aviso "sao especificos da
// GOOD. Girassol/AMB teriam outros" — ou seja, a extensao so servia a GOOD.
// Agora ela PERGUNTA ao sistema quais sao os ids da empresa daquela
// devolucao. Nao adivinhamos empresa por aba aberta nem por chute: quem
// dispara diz qual e, e o servidor responde com os ids DELA.
//
// Cada empresa responde na propria area, porque a sessao de cada uma vive
// num caminho diferente (a da AMB nao chega na raiz).
// ⚠️ 30/09 - A GIRASSOL. Entrou na Bridge do repo Devolucoes em 28/09 e NAO
// nesta copia — a que o dono tem instalada. Ele foi emitir a 1a NF de
// devolucao da Girassol e levou "empresa desconhecida na extensao".
// A regra da casa e "portar tudo, sempre"; aqui ficou pra tras.
// 2.1.21 (V-09): por isso a lista NAO e mais escrita aqui — vem da FICHA (tb-empresas.js),
// chaveada pelo id canonico (good, ambtotal, girassol). A raiz (GOOD) precisa do ?empresa=.
const ENDERECO_IDS = {};
const PREFIXO_REGISTRO = {};
for (const _k of tbEmpresas()) {
  const _f = tbFicha(_k);
  ENDERECO_IDS[_f.canonico] = _f.devolucoes + '/api/ids-fiscais' + (_f.devolucoes === '' ? '?empresa=' + _f.canonico : '');
  PREFIXO_REGISTRO[_f.canonico] = _f.devolucoes;
}

// Ultimo recurso SO PRA GOOD: se o servidor nao responder, a GOOD continua
// funcionando como sempre funcionou. Para as demais empresas nao ha padrao —
// emitir com id de outra empresa seria pior do que nao emitir.
const GOOD_PADRAO = {
  idNaturezaOperacao: '5776118802',  // "Devolucao de Mercadoria - Entrada"
  idEmpresaControl: '4956030980',
};

const cacheIds = {};   // empresa -> { quando, fixos }

/* 2.1.19 (P1-06 da auditoria do Codex no Devoluções, 15/11) - A EMPRESA MANDA EM TODAS AS ETAPAS. Os ids fiscais ja
   vinham da empresa certa (ENDERECO_IDS), mas o PUT do registro usava `indexOf('amb') === 0 ? '/amb' : ''` em QUATRO
   lugares: a GIRASSOL caia na raiz — a tabela da GOOD. Com sessao admin da GOOD aberta e um id coincidente, a NF da
   Girassol era gravada numa devolucao da GOOD, e o registro certo que o painel fazia depois nao desfazia o errado.
   Agora um unico mapa, com a mesma lista do ENDERECO_IDS (os dois montados da ficha, acima); empresa fora dele = null
   (nao registra em lugar nenhum). */
function chaveDaEmpresa(empresa) {
  const alvo = String(empresa || 'good').trim().toLowerCase();
  const f = tbFicha(alvo);   // 2.1.21: qualquer forma do nome (amb, ambtotal, gimpo...) vira o id canonico da ficha
  return f ? f.canonico : alvo;
}
function prefixoDaEmpresa(empresa) {
  const chave = chaveDaEmpresa(empresa);
  return Object.prototype.hasOwnProperty.call(PREFIXO_REGISTRO, chave) ? PREFIXO_REGISTRO[chave] : null;
}
/* 2.1.19 - registro que nao gravou entra na fila persistida (reg_pendentes), em TODO caminho — antes so o tardio
   entrava; o normal so logava "painel deve registrar". A fila e drenada em toda subida do worker e entregue a
   qualquer painel do Devoluces que abrir (ct-devolucoes), pra aparecer mesmo com o painel que pediu ja fechado. */
/* Codex #904 (P2): enfileirar, limpar e drenar faziam ler→filtrar→gravar o array INTEIRO sem coordenacao — um limpar
   do painel no meio de um enfileirar apagava a pendencia nova. Toda mutacao da fila passa por UMA corrente de
   promessas (mutarFila): le, transforma, grava, uma por vez. */
/* 2.1.34 (23/12/2026 — auditoria do Codex de 14/12, A325: "A fila da extensao descarta vinculos fiscais ainda pendentes").
   Cada pendencia e uma NF que JA EXISTE no Bling e ainda nao esta no card: perder uma = nota sem card. A fila perdia de
   tres jeitos, e nenhum avisava:
     · a 31a pendencia expulsava a 1a (`slice(-30)`)                          → agora nao ha teto: todas ficam;
     · a leitura do storage falhava, virava "fila vazia" e a gravacao seguinte
       deixava SO a pendencia nova                                             → leitura que falha NAO grava nada: a
       pendencia nova espera na memoria (_regNaMemoria) e entra na proxima mutacao que conseguir ler;
     · depois de 7 dias a drenagem jogava fora                                 → ela so para de insistir sozinha; a
       pendencia FICA na lista, e o painel da empresa dela mostra e regrava (ver drenarRegPendentes).
   E duas notas do MESMO card sao duas pendencias (a identidade passa a incluir a nota). */
let _filaReg = Promise.resolve();
let _regNaMemoria = [];   // pendencias que ainda nao chegaram ao storage (a leitura ou a gravacao falhou)
function mesmaPendencia(a, b) {
  return String(a.devolucaoId) === String(b.devolucaoId) && String(a.empresa) === String(b.empresa) && String(a.id) === String(b.id);
}
function mutarFila(transformar) {
  const passo = _filaReg.then(async () => {
    const kP = 'reg_pendentes';
    const lido = (await chrome.storage.local.get([kP]))[kP];   // falhou: LANCA — nada e gravado por cima do que nao se leu
    if (lido != null && !Array.isArray(lido)) throw new Error('fila de registros ilegivel');
    const atu = (lido || []).slice();
    for (const m of _regNaMemoria) { if (!atu.some(x => mesmaPendencia(x, m))) atu.push(m); }
    const nova = await transformar(atu.slice());
    if (!Array.isArray(nova)) return atu;
    await chrome.storage.local.set({ [kP]: nova });   // falhou: LANCA — o que estava na memoria continua la
    _regNaMemoria = [];
    return nova;
  });
  _filaReg = passo.catch(() => {});   // uma falha nao trava as seguintes
  return passo;
}
async function enfileirarRegistro(item) {
  try {
    await mutarFila((atu) => {
      if (!atu.some(x => mesmaPendencia(x, item))) atu.push(item);
      return atu;
    });
  } catch (eP) {
    /* o storage nao leu ou nao gravou: a pendencia fica na memoria e entra na proxima mutacao (e o painel ja a ve) */
    if (!_regNaMemoria.some(x => mesmaPendencia(x, item))) _regNaMemoria.push(item);
    console.log('[Bridge] pendencia de registro guardada so na memoria (storage falhou):', eP && eP.message || eP);
  }
}
/* 2.1.34 (23/12/2026 — auditoria do Codex A324: "A Toolbox remove um registro pendente mesmo quando a empresa informa
   falha"). A extensao decidia so pelo HTTP: 200 com `ok:false` no corpo (card que nao existe, banco que recusou) ou um
   corpo ilegivel contavam como "registrado" — a pendencia saia da fila e o painel recebia "a extensao gravou". Agora so
   vale a confirmacao INEQUIVOCA: HTTP 2xx E o corpo dizendo `ok: true` (o servidor so diz isso com a nota no card).
   Qualquer outra coisa lanca, com o motivo que o servidor deu — e quem chama mantem a pendencia. */
async function exigirRegistroConfirmado(r) {
  let j = null;
  try { j = await r.json(); } catch (e) { j = null; }
  if (r && r.ok && j && j.ok === true) return;
  const motivo = (j && j.erro) ? String(j.erro).slice(0, 300) : ((r && r.ok) ? 'o servidor respondeu sem confirmar o registro' : '');
  throw new Error('HTTP ' + (r && r.status) + (motivo ? ' — ' + motivo : ''));
}

async function idsFiscaisDaEmpresa(empresa) {
  // b324 - o padrao 'good' na AUSENCIA de empresa foi o que deixou a AMB
  // emitir com os ids da GOOD: uma chamada do painel da AMB veio sem o campo
  // e caiu aqui em silencio. O padrao continua (a GOOD sempre chamou sem
  // empresa e nao vou quebrar isso), mas agora fica REGISTRADO no console —
  // se aparecer "assumindo good por omissao" numa aba da AMB, e este bug.
  if (!empresa) console.warn('[Bridge] chamada SEM empresa — assumindo good por omissao');
  const chave = chaveDaEmpresa(empresa);
  const caminho = ENDERECO_IDS[chave];
  if (!caminho) throw new Error('empresa desconhecida na extensao: ' + chave);

  // cache curto: varias devolucoes seguidas nao repetem a consulta
  const c = cacheIds[chave];
  if (c && (Date.now() - c.quando) < 10 * 60 * 1000) return c.fixos;

  const fresco = await buscarIdsNoServidor(chave);
  if (fresco.fixos) return fresco.fixos;
  const dados = fresco.dados;

  /* 2.1.23 - o servidor nao deu os ids (o caso de sempre: sem login no painel do Devolucoes neste navegador). Vale o que
     ELE MESMO respondeu da ultima vez que deu certo, guardado aqui. */
  const guardados = await lerIdsGuardados(chave);
  if (guardados) {
    console.warn('[Bridge] servidor nao devolveu os ids de "' + chave + '"; usando os guardados da ultima resposta boa');
    return guardados;
  }

  if (chave === 'good') {
    console.warn('[Bridge] servidor nao devolveu os ids da GOOD; usando o padrao conhecido');
    return GOOD_PADRAO;
  }
  // sem padrao pra outras empresas: recusa em vez de emitir com id errado
  throw new Error(
    'Nao consegui os IDs fiscais da empresa "' + chave + '"'
    + (dados && dados.erro ? (': ' + dados.erro) : '')
    + '. Sem eles a nota sairia na empresa ou natureza erradas — nao emiti nada.'
    + ' Entre UMA vez no painel do Devolucoes desta empresa neste navegador: a extensao guarda os dados e nao pede de novo.'
  );
}

/* 2.1.23 (pedido do dono, 27/11: "da um jeito de nao precisar logar la") - OS IDS FISCAIS FICAM GUARDADOS NO NAVEGADOR.
   Os dois numeros (natureza de operacao e empresa) sao fixos de cada empresa e quem os conhece e o servidor do
   Devolucoes, que so responde com login no painel dele. A ponte passou a rodar tambem no CHECKOUT (2.1.22), onde
   ninguem esta logado no Devolucoes — e a devolucao parava em "sessao invalida ou expirada".
   Agora: toda resposta BOA do servidor e guardada (chrome.storage.local, por empresa) e, quando o servidor nao
   responde, vale a guardada. Com login, o servidor continua mandando (e atualiza a guardada). A guardada vale 180 dias
   sem ser renovada — depois disso volta a pedir o login uma vez, pra nao emitir com numero que ja mudou.
   Alem do uso, o painel do Devolucoes aberto e logado ja renova (aquecerIdsFiscais), sem ninguem gerar nota. */
const IDS_GUARDADOS_CHAVE = 'ids_fiscais_';
const IDS_GUARDADOS_MS = 180 * 24 * 60 * 60 * 1000;
const _soDigitos = (v) => typeof v === 'string' && /^\d{4,20}$/.test(v);
function idsFiscaisDoPedido(payload) {
  const f = payload && payload.idsFiscais;
  if (!f || typeof f !== 'object' || !_soDigitos(f.idNaturezaOperacao) || !_soDigitos(f.idEmpresaControl)) return null;
  return { idNaturezaOperacao: f.idNaturezaOperacao, idEmpresaControl: f.idEmpresaControl };
}
async function buscarIdsNoServidor(chave) {
  let dados = null;
  try {
    const r = await fetch(API_SISTEMA + ENDERECO_IDS[chave], { credentials: 'include' });
    dados = await r.json();
  } catch (e) { dados = null; }
  if (!(dados && dados.ok && dados.idNaturezaOperacao && dados.idEmpresaControl)) return { fixos: null, dados };
  const fixos = { idNaturezaOperacao: String(dados.idNaturezaOperacao), idEmpresaControl: String(dados.idEmpresaControl) };
  cacheIds[chave] = { quando: Date.now(), fixos };
  /* so numero com cara de id e guardado; storage que falha nao atrapalha a nota de agora */
  if (_soDigitos(fixos.idNaturezaOperacao) && _soDigitos(fixos.idEmpresaControl)) {
    try { await chrome.storage.local.set({ [IDS_GUARDADOS_CHAVE + chave]: { quando: Date.now(), idNaturezaOperacao: fixos.idNaturezaOperacao, idEmpresaControl: fixos.idEmpresaControl } }); } catch (e) { /* segue */ }
  }
  return { fixos, dados };
}
async function lerIdsGuardados(chave) {
  let g = null;
  try { g = (await chrome.storage.local.get([IDS_GUARDADOS_CHAVE + chave]))[IDS_GUARDADOS_CHAVE + chave]; } catch (e) { g = null; }
  if (!g || typeof g !== 'object' || !_soDigitos(g.idNaturezaOperacao) || !_soDigitos(g.idEmpresaControl)) return null;
  const idade = Date.now() - Number(g.quando);
  if (!(idade >= 0 && idade < IDS_GUARDADOS_MS)) return null;
  return { idNaturezaOperacao: g.idNaturezaOperacao, idEmpresaControl: g.idEmpresaControl };
}
/* o painel do Devolucoes abriu (ct-devolucoes avisa): renova a guardada da empresa DAQUELA pagina. Calado: sem login,
   nao muda nada. No maximo uma ida ao servidor a cada 10 min por empresa (o mesmo cache de sempre). */
function empresaDaPaginaDoDevolucoes(url) {
  let u = null;
  try { u = new URL(String(url || '')); } catch (e) { return null; }
  if (u.origin !== API_SISTEMA) return null;
  let melhor = null;
  for (const chave of Object.keys(PREFIXO_REGISTRO)) {
    const pref = PREFIXO_REGISTRO[chave];
    if (pref === '') { if (melhor === null) melhor = chave; continue; }
    if (u.pathname === pref || u.pathname.indexOf(pref + '/') === 0) return chave;
  }
  return melhor;
}
async function aquecerIdsFiscais(url) {
  const chave = empresaDaPaginaDoDevolucoes(url);
  if (!chave || !ENDERECO_IDS[chave]) return;
  const c = cacheIds[chave];
  if (c && (Date.now() - c.quando) < 10 * 60 * 1000) return;
  try { await buscarIdsNoServidor(chave); } catch (e) { /* calado */ }
}

const esperar = (ms) => new Promise(r => setTimeout(r, ms));

// ============================================================
// ESPIAO DE CABECALHOS (v1.4.1)
// Observa a chamada obter-dados-devolucao feita pelo PROPRIO Bling
// (clique manual do Diego) e memoriza os cabecalhos exatos.
// Nossas chamadas levam o marcador X-GD-Bridge e sao ignoradas.
// ============================================================
let capturaEspiao = null; // { quando, url, headers: [{name, value}] }

try {
  chrome.webRequest.onSendHeaders.addListener(
    (det) => {
      try {
        if (!det.url || det.url.indexOf('obter-dados-devolucao') === -1) return;
        const hs = det.requestHeaders || [];
        const nossa = hs.some(h => (h.name || '').toLowerCase() === 'x-gd-bridge');
        if (nossa) return; // ignora nossas proprias tentativas
        capturaEspiao = {
          quando: Date.now(),
          url: det.url,
          headers: hs.map(h => ({ name: h.name, value: h.value || '' })),
        };
        try {
          chrome.storage.session.set({ capturaEspiao: capturaEspiao }).then(() => {}, () => {});
        } catch (e) { /* storage indisponivel; fica so em memoria */ }
        console.log('[Bridge/espiao] cracha capturado de', det.url, '->', hs.map(h => h.name).join(', '));
      } catch (e) { /* nunca deixa o espiao quebrar nada */ }
    },
    { urls: ['https://www.bling.com.br/*'] },
    ['requestHeaders', 'extraHeaders']
  );
  console.log('[Bridge/espiao] ligado, aguardando um "Gerar devolucao" manual pra copiar o cracha');
} catch (e) {
  console.log('[Bridge/espiao] webRequest indisponivel:', e.message || e);
}

// Recupera a captura (memoria ou sessao do navegador)
async function obterCapturaEspiao() {
  if (capturaEspiao) return capturaEspiao;
  try {
    const st = await chrome.storage.session.get('capturaEspiao');
    if (st && st.capturaEspiao) capturaEspiao = st.capturaEspiao;
  } catch (e) { /* sem storage; segue */ }
  return capturaEspiao;
}

// Converte a captura em cabecalhos utilizaveis num fetch:
// tira os que o navegador poe sozinho / nao deixa a gente por.
function montarEspelho(cap) {
  if (!cap || !cap.headers || !cap.headers.length) return null;
  const proibidos = ['cookie', 'host', 'connection', 'content-length', 'accept-encoding', 'origin', 'x-gd-bridge'];
  const headers = {};
  let referrer = null;
  for (const h of cap.headers) {
    const n = (h.name || '').toLowerCase();
    if (!n) continue;
    if (n === 'referer') { referrer = h.value || null; continue; }
    if (proibidos.indexOf(n) !== -1) continue;
    if (n.indexOf('sec-') === 0 || n === 'priority') continue;
    headers[h.name] = h.value || '';
  }
  return { headers: headers, referrer: referrer, nomes: cap.headers.map(h => h.name).join(', ') };
}

// Resultados vindos de dentro da pagina do Bling: execId -> resolve
const aguardandoResultado = new Map();

// ============================================================
// Listener principal (2 papeis):
//  a) pedido do painel (via content.js) pra criar devolucao
//  b) resultado vindo de dentro da pagina do Bling
// ============================================================
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  // b) resultado da pagina do Bling
  if (msg && msg.tipo === 'BLING_DEVOLUCAO_RESULTADO_PAGINA' && msg.execId) {
    const resolve = aguardandoResultado.get(msg.execId);
    if (resolve) {
      aguardandoResultado.delete(msg.execId);
      resolve(msg);
    }
    sendResponse({ recebido: true });
    return false;
  }

  // c) 2.1.19 - o painel do Devolucoes pergunta pelas pendencias de registro / pede pra limpar as que gravou
  if (msg && msg.tipo === 'BLING_FALHAS_REGISTRO') {
    /* 2.1.23: painel do Devolucoes aberto = boa hora de renovar os ids fiscais guardados da empresa dele */
    aquecerIdsFiscais(sender && sender.tab && sender.tab.url);
    (async () => { let fila = []; try { fila = (await chrome.storage.local.get(['reg_pendentes'])).reg_pendentes || []; } catch (e) {}
      if (!Array.isArray(fila)) fila = [];
      for (const m of _regNaMemoria) { if (!fila.some(x => mesmaPendencia(x, m))) fila.push(m); }   // 2.1.34: as que ainda nao chegaram ao storage tambem aparecem
      sendResponse({ ok: true, falhas: fila.map(f => ({ empresa: f.empresa, devolucaoId: f.devolucaoId, idNotaDevolucao: f.id, numero: f.numero, quando: f.quando, erro: f.erro || null })) }); })();
    return true;
  }
  if (msg && msg.tipo === 'BLING_FALHAS_REGISTRO_LIMPAR') {
    (async () => {
      const fora = new Set((msg.chaves || []).map(String));
      /* a chave do painel: `empresa:devolucao` (todas as notas daquele card — o painel antigo) ou, 2.1.34,
         `empresa:devolucao:idDaNota` (so aquela nota: com duas notas pendentes do mesmo card, gravar uma nao limpa a outra) */
      const fica = (f) => !fora.has(String(f.empresa) + ':' + String(f.devolucaoId)) && !fora.has(String(f.empresa) + ':' + String(f.devolucaoId) + ':' + String(f.id));
      /* 2.1.34: a limpeza que nao conseguiu ler/gravar a fila NAO responde "restam 0" — diz que nao limpou */
      try {
        const resto = await mutarFila((fila) => fila.filter(fica));
        sendResponse({ ok: true, restam: resto.length });
      } catch (e) {
        _regNaMemoria = _regNaMemoria.filter(fica);
        sendResponse({ ok: false, erro: 'nao consegui gravar a fila de registros: ' + String((e && e.message) || e).slice(0, 150) });
      } })();
    return true;
  }

  // d) 2.1.24 - o checkout pede pra anotar uma OCORRENCIA no historico do pedido de venda (o "OK - ... - via Checkout Offline")
  if (msg && msg.tipo === 'BLING_OCORRENCIA_ADICIONAR') {
    adicionarOcorrencia(msg.payload).then(sendResponse, (e) => sendResponse({ ok: false, codigo: 'FALHA', erro: String((e && e.message) || e).slice(0, 200) }));
    return true;
  }

  // e) 2.1.27 - o checkout pede pra CANCELAR a NF-e no Bling (o servidor dele ja conferiu que pode)
  if (msg && msg.tipo === 'BLING_NF_CANCELAR') {
    cancelarNF(msg.payload).then(sendResponse, (e) => sendResponse({ ok: false, codigo: 'TALVEZ', erro: String((e && e.message) || e).slice(0, 200) }));
    return true;
  }

  // a) pedido do painel
  if (!msg || msg.tipo !== 'BLING_DEVOLUCAO_CRIAR') {
    return false; // nao e nossa mensagem
  }

  const painelTab = sender && sender.tab ? sender.tab : null;

  gerarDevolucao(msg.payload, painelTab)
    .then(resultado => sendResponse({ ok: true, resultado }))
    /* 28/08 (pedido do lote de devoluções): CODIGO ESTAVEL junto do erro — o script de lote
       classificava por texto da mensagem, que quebrava se alguem reescrevesse a frase.
       Contrato: JA_EXISTE (anti-duplicata) | TIMEOUT (90s, indeterminado) | NAO_LOGADO (2.1.4: 401 UNAUTHENTICATED em todas) |
       RASCUNHO_CRIADO (NF criada, emissao/registro falhou — vem idNotaDevolucao/numero) |
       FALHA (resto). Os textos permanecem intactos. */
    .catch(err => sendResponse({
      ok: false,
      codigo: err.codigo || 'FALHA',
      erro: err.message || String(err),
      idNotaDevolucao: err.idNotaDevolucao || null,
      numero: err.numero || null,
    }));

  return true; // mantem o canal aberto pra resposta async
});

// ============================================================
// Orquestra: acorda uma aba do Bling, injeta o fluxo, espera o
// resultado por mensagem e volta pro painel. Nunca fica mudo.
// payload = { idNFOriginal, idLoja, emitir }
// ============================================================
async function gerarDevolucao(payload, painelTab) {
  const { idNFOriginal, idLoja, emitir, idDeposito } = payload || {};
  // b297 - de qual empresa e esta devolucao? Quem dispara diz; na falta,
  // 'good' (que era o unico comportamento existente ate aqui).
  const empresa = String((payload && payload.empresa) || 'good').trim().toLowerCase();

  if (!idNFOriginal) throw new Error('idNFOriginal obrigatorio');

  let etapa = 'preparando';
  let execId = null;

  const trabalho = (async () => {
    // b297 - PRIMEIRO os ids da empresa: falhando aqui, nada e emitido
    etapa = 'buscando os IDs fiscais da empresa (' + empresa + ')';
    console.log('[Bridge] etapa:', etapa);
    /* 2.1.23 - quem pede pode MANDAR os ids (payload.idsFiscais): o checkout os tem nas variaveis do servico dele e,
       com eles, a nota sai sem ninguem logado no Devolucoes. So vale o par completo e com cara de id; qualquer outra
       coisa e ignorada e segue o caminho de sempre (servidor do Devolucoes → guardados). */
    const fixosDoPedido = idsFiscaisDoPedido(payload);
    if (fixosDoPedido) console.log('[Bridge] ids fiscais vieram no pedido (checkout)');
    const fixosDaEmpresa = fixosDoPedido || await idsFiscaisDaEmpresa(empresa);

    etapa = 'procurando aba do Bling';
    console.log('[Bridge] etapa:', etapa);
    const tab = await acharAbaBling();

    // ---- ACORDA a aba (Edge congela abas paradas) ----
    etapa = 'acordando a aba do Bling';
    console.log('[Bridge] etapa:', etapa, '->', tab.url || tab.id);
    try {
      await chrome.tabs.update(tab.id, { active: true, autoDiscardable: false });
      if (tab.windowId != null) {
        await chrome.windows.update(tab.windowId, { focused: true });
      }
    } catch (e) {
      console.log('[Bridge] aviso ao acordar aba:', e.message || e);
    }
    await esperar(600); // da tempo da aba descongelar

    // ---- injeta o fluxo; o resultado volta por MENSAGEM ----
    execId = 'exec_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    const promResultado = new Promise(resolve => aguardandoResultado.set(execId, resolve));

    // Se o espiao ja copiou o cracha do Bling, manda junto (modo espelho)
    const captura = await obterCapturaEspiao();
    const espelho = montarEspelho(captura);
    if (espelho) {
      console.log('[Bridge] usando cracha do espiao:', espelho.nomes);
    } else {
      console.log('[Bridge] espiao ainda sem cracha (nenhum Gerar devolucao manual visto nesta sessao)');
    }

    etapa = 'injetando na aba do Bling (' + (tab.url || 'tab ' + tab.id) + ')';
    console.log('[Bridge] etapa:', etapa);
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: fluxoDevolucaoNaPagina,
        args: [{
          execId: execId,
          idNFOriginal: String(idNFOriginal),
          idLoja: (idLoja !== undefined && idLoja !== null && String(idLoja).trim() !== '')
            ? String(idLoja).trim()
            : '0',
          emitir: !!emitir,
          idDepositoEscolhido: (idDeposito != null && String(idDeposito).trim() !== '') ? String(idDeposito).trim() : null,
          fixos: fixosDaEmpresa,   // b297 - vieram do servidor, da empresa certa
          empresa: chaveDaEmpresa(empresa),   // 2.1.19 - pra recusa dizer qual empresa foi pedida
          apiRevision: BLING_API_REVISION,
          espelho: espelho,
        }],
      });
    } catch (e) {
      throw new Error(
        'Nao consegui executar na aba do Bling: ' + (e.message || String(e)) +
        '. Recarregue a aba do Bling (F5) e tente de novo.'
      );
    }

    etapa = 'aguardando a pagina do Bling terminar o trabalho';
    console.log('[Bridge] etapa:', etapa);
    const resposta = await promResultado;

    if (!resposta.ok) {
      /* Codex #236 r4 (P1): se a falha veio DEPOIS de a nota existir (emissao recusada), o
         rascunho e registrado ANTES de reportar o erro — senao o vinculo se perde e o
         proximo clique emite em DUPLICIDADE. */
      let _rascunhoRegistrado = false;   // Codex #236 r5
      if (payload.devolucaoId && resposta.resultado && resposta.resultado.idNotaDevolucao) {
        try {
          const _prefR = prefixoDaEmpresa(payload.empresa);   // 2.1.19: por empresa, nunca a raiz por omissao
          if (_prefR === null) throw new Error('empresa sem area de registro: ' + chaveDaEmpresa(payload.empresa));
          const rR2 = await fetch(API_SISTEMA + _prefR + '/api/admin/registrar-devolucao-gerada/' + encodeURIComponent(payload.devolucaoId), {
            method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ nf_devolucao_id_bling: String(resposta.resultado.idNotaDevolucao), nf_devolucao_numero: String(resposta.resultado.numero || '') }),
          });
          await exigirRegistroConfirmado(rR2);   // Codex #236 r5: 401/500 aqui NAO e recuperacao — cai no catch como falha (2.1.34: e o 200 sem `ok:true` tambem)
          console.log('[Bridge] rascunho registrado apesar da falha de emissao: ok (' + rR2.status + ')');
          _rascunhoRegistrado = true;
        } catch (e2) {
          console.log('[Bridge] registro do rascunho FALHOU (vincule manualmente):', e2.message || e2);
          await enfileirarRegistro({ devolucaoId: payload.devolucaoId, empresa: chaveDaEmpresa(payload.empresa), id: String(resposta.resultado.idNotaDevolucao), numero: String(resposta.resultado.numero || ''), quando: Date.now(), erro: String(e2.message || e2) });
        }
      }
      /* Codex #236 r5: quando o registro do rascunho nao confirmou, o id viaja na mensagem —
         o operador consegue vincular na mao em vez de re-emitir em duplicidade. */
      const _idInfo = (!_rascunhoRegistrado && resposta.resultado && resposta.resultado.idNotaDevolucao)
        ? ' [ATENCAO: a NF de devolucao JA FOI CRIADA no Bling — id ' + resposta.resultado.idNotaDevolucao + (resposta.resultado.numero ? ', numero ' + resposta.resultado.numero : '') + ' — vincule pelo painel em vez de gerar de novo]' : '';
      const _eF = new Error((resposta.erro || 'Erro desconhecido dentro da aba do Bling') + _idInfo);
      _eF.codigo = resposta.codigo || ((resposta.resultado && resposta.resultado.idNotaDevolucao) ? 'RASCUNHO_CRIADO' : 'FALHA');
      if (resposta.resultado && resposta.resultado.idNotaDevolucao) {
        _eF.idNotaDevolucao = String(resposta.resultado.idNotaDevolucao);
        _eF.numero = String(resposta.resultado.numero || '');
      }
      throw _eF;
    }

    // v1.4.2: GRAVA o resultado direto no sistema (nao depende do painel
    // estar esperando - se o painel der timeout, nada se perde).
    if (payload.devolucaoId && resposta.resultado && resposta.resultado.idNotaDevolucao) {
      const chaveReg = chaveDaEmpresa(payload.empresa);
      try {
        /* Codex #236 r3: a AMB responde na PROPRIA area (/amb) — a sessao dela nao chega na
           raiz, entao registrar na rota da GOOD nunca autenticava e o fallback falhava calado.
           2.1.19: e a Girassol em /girassol — um mapa so (prefixoDaEmpresa), nunca a raiz por omissao. */
        const _prefEmp = prefixoDaEmpresa(payload.empresa);
        if (_prefEmp === null) throw new Error('empresa sem area de registro: ' + chaveReg);
        const rReg = await fetch(API_SISTEMA + _prefEmp + '/api/admin/registrar-devolucao-gerada/' + encodeURIComponent(payload.devolucaoId), {
          method: 'PUT',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nf_devolucao_id_bling: String(resposta.resultado.idNotaDevolucao),
            nf_devolucao_numero: String(resposta.resultado.numero || ''),
          }),
        });
        await exigirRegistroConfirmado(rReg);   // Codex #236 r3: nao-2xx e FALHA, nao um numero no log (2.1.34: e o 200 sem `ok:true` tambem)
        console.log('[Bridge] auto-registro no sistema (' + chaveReg + '): ok (' + rReg.status + ')');
        resposta.resultado.auto_registro = { ok: true, status: rReg.status, empresa: chaveReg };   // 2.1.19: o painel sabe
      } catch (e) {
        console.log('[Bridge] auto-registro falhou (painel deve registrar):', e.message || e);
        resposta.resultado.auto_registro = { ok: false, empresa: chaveReg, erro: String(e.message || e) };
        await enfileirarRegistro({ devolucaoId: payload.devolucaoId, empresa: chaveReg, id: String(resposta.resultado.idNotaDevolucao), numero: String(resposta.resultado.numero || ''), quando: Date.now(), erro: String(e.message || e) });
      }
    }

    return resposta.resultado;
  })();

  // Trava de seguranca: nunca deixa o painel esperando mais de 90s (SEFAZ tem dias lentos)
  const limite = new Promise((_, reject) => {
    setTimeout(() => {
      const eT = new Error('A extensao travou na etapa "' + etapa + '" (90s). A NF PODE ter sido criada mesmo assim - clique em Gerar de novo que o sistema confere e vincula. Se persistir, recarregue a aba do Bling (F5) e a pagina do painel (Ctrl+Shift+R) e tente de novo.');
      eT.codigo = 'TIMEOUT';   // resultado INDETERMINADO — o consumidor tardio pode registrar depois
      reject(eT);
    }, 90000);
  });

  try {
    return await Promise.race([trabalho, limite]);
  } finally {
    // limpeza + volta pro painel (mesmo em erro/timeout)
    /* Codex #236 r5 (P1): no TIMEOUT a operacao na aba do Bling CONTINUA — deletar o resolver
       jogava fora o resultado tardio (a NF podia ter sido criada e ninguem registrava). Agora
       o lugar do resolver recebe um consumidor tardio que faz o auto-registro quando (e se) o
       resultado chegar, por ate 15 min; fluxo normal segue deletando. */
    if (execId) {
      const _aindaEsperando = aguardandoResultado.has(execId);
      aguardandoResultado.delete(execId);
      if (_aindaEsperando && payload && payload.devolucaoId) {
        aguardandoResultado.set(execId, async function (mTard) {
          try {
            const rTard = mTard && mTard.resultado;
            if (!(rTard && rTard.idNotaDevolucao)) return;
            const _prefT = prefixoDaEmpresa(payload.empresa);   // 2.1.19: por empresa
            if (_prefT === null) throw new Error('empresa sem area de registro: ' + chaveDaEmpresa(payload.empresa));
            const rT = await fetch(API_SISTEMA + _prefT + '/api/admin/registrar-devolucao-gerada/' + encodeURIComponent(payload.devolucaoId), {
              method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ nf_devolucao_id_bling: String(rTard.idNotaDevolucao), nf_devolucao_numero: String(rTard.numero || '') }),
            });
            await exigirRegistroConfirmado(rT);   // 2.1.34 (A324)
            console.log('[Bridge] resultado TARDIO (pos-timeout) registrado: ok');
          } catch (eT) {
            /* Codex #236 r6 (P1): falha aqui deixava o rascunho orfao pra sempre (e a proxima
               geracao travada pelo devolucaoExistente). Agora a pendencia PERSISTE no storage
               e re-tenta: na hora (3x com espera crescente) e em toda subida do worker. */
            console.log('[Bridge] registro tardio falhou (vai re-tentar):', eT.message || eT);
            await enfileirarRegistro({ devolucaoId: payload.devolucaoId, empresa: chaveDaEmpresa(payload.empresa), id: String(mTard.resultado.idNotaDevolucao), numero: String(mTard.resultado.numero || ''), quando: Date.now(), erro: String(eT.message || eT) });
            drenarRegPendentes(30000);
          }
        });
        setTimeout(function () { aguardandoResultado.delete(execId); }, 900000);
      }
    }
    if (painelTab && painelTab.id != null) {
      try {
        await chrome.tabs.update(painelTab.id, { active: true });
        if (painelTab.windowId != null) {
          await chrome.windows.update(painelTab.windowId, { focused: true });
        }
      } catch (e) { /* painel pode ter fechado; ignora */ }
    }
  }
}

// Acha uma aba aberta do Bling (prefere ativa, depois acordada)
async function acharAbaBling() {
  const tabs = await chrome.tabs.query({ url: 'https://*.bling.com.br/*' });
  console.log('[Bridge] abas do Bling encontradas:', tabs ? tabs.length : 0);
  if (!tabs || tabs.length === 0) {
    throw new Error('Nenhuma aba do Bling aberta. Abra www.bling.com.br numa aba, faca login e tente de novo.');
  }
  const tab =
    tabs.find(t => t.active && !t.discarded) ||
    tabs.find(t => !t.discarded && t.status === 'complete') ||
    tabs.find(t => t.status === 'complete') ||
    tabs[0];
  console.log('[Bridge] usando aba:', tab.id, tab.url || '(sem url)', tab.discarded ? '(dormindo)' : '(acordada)');
  return tab;
}

// ============================================================
// TUDO ABAIXO RODA DENTRO DA ABA DO BLING (funcao auto-contida:
// nao pode usar nada de fora - por isso os helpers ficam dentro).
// Devolve o resultado por chrome.runtime.sendMessage (nao pelo
// retorno da injecao, que congela junto com a aba).
// ============================================================
function fluxoDevolucaoNaPagina(p) {
  async function rodar() {
    // ---------- helpers ----------
    function escapeXajax(s) {
      return String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }
    function formatarQtde(q) {
      const n = Number(q);
      if (!isFinite(n)) return '1,00';
      return n.toFixed(2).replace('.', ',');
    }
    function formatarValor(v) {
      const n = Number(v);
      if (!isFinite(n)) return '0,0000000000';
      return n.toFixed(10).replace('.', ',');
    }
    function formatarCpfCnpj(numero) {
      const d = String(numero || '').replace(/\D/g, '');
      if (d.length === 11) {
        return d.slice(0,3) + '.' + d.slice(3,6) + '.' + d.slice(6,9) + '-' + d.slice(9);
      }
      if (d.length === 14) {
        return d.slice(0,2) + '.' + d.slice(2,5) + '.' + d.slice(5,8) + '/' + d.slice(8,12) + '-' + d.slice(12);
      }
      return numero || '';
    }
    function formatarCep(cep) {
      const d = String(cep || '').replace(/\D/g, '');
      if (d.length === 8) {
        return d.slice(0,2) + '.' + d.slice(2,5) + '-' + d.slice(5);
      }
      return cep || '';
    }
    function entry(key, valueXml) {
      return '<e><k>' + escapeXajax(key) + '</k><v>' + valueXml + '</v></e>';
    }
    function leaf(value) {
      return escapeXajax(value == null ? '' : String(value));
    }
    function montarXmlDevolucao(itens, contato) {
      const produtosXml = '<xjxobj>' + Object.keys(itens).map(function (idItem) {
        const it = itens[idItem] || {};
        const inner = '<xjxobj>' +
          entry('quantidade', leaf(formatarQtde(it.quantidade))) +
          entry('valor', leaf(formatarValor(it.valor))) +
        '</xjxobj>';
        return entry(String(idItem), inner);
      }).join('') + '</xjxobj>';

      const end = contato.endereco || {};

      // b325 - normaliza telefone brasileiro pro formato que o Bling aceita.
      // Tira DDI 55, mantem so digitos, e devolve (XX) XXXX-XXXX ou
      // (XX) XXXXX-XXXX. Fora disso -> vazio.
      function telefoneBR(v) {
        let d = String(v == null ? '' : v).replace(/\D/g, '');
        if (d.length > 11 && d.startsWith('55')) d = d.slice(2);   // DDI
        if (d.length === 11) return '(' + d.slice(0,2) + ') ' + d.slice(2,7) + '-' + d.slice(7);
        if (d.length === 10) return '(' + d.slice(0,2) + ') ' + d.slice(2,6) + '-' + d.slice(6);
        return '';   // sem DDD ou lixo: melhor vazio que invalido
      }

      const contatoXml = '<xjxobj>' +
        entry('nome',           leaf(contato.nome)) +
        entry('id',             leaf(contato.id)) +
        entry('tipo',           leaf(contato.tipoPessoa || 'F')) +
        entry('cnpj',           leaf(formatarCpfCnpj(contato.numeroDocumento))) +
        entry('ie',             leaf(contato.ie || '')) +
        entry('indIEDest',      leaf(contato.contribuinte != null ? String(contato.contribuinte) : '9')) +
        entry('rg',             leaf(contato.rg || '')) +
        entry('nomePais',       leaf(end.pais || '')) +
        entry('idPais',         leaf('')) +
        entry('cep',            leaf(formatarCep(end.cep))) +
        entry('cidade',         leaf(end.municipio || '')) +
        entry('idMunicipio',    leaf(contato.idMunicipio || '')) +
        entry('uf',             leaf(end.uf || '')) +
        entry('endereco',       leaf(end.endereco || '')) +
        entry('enderecoNro',    leaf(end.numero || '')) +
        entry('bairro',         leaf(end.bairro || '')) +
        entry('complemento',    leaf(end.complemento || '')) +
        entry('email',          leaf(contato.email || '')) +
        // b325 - TELEFONE SANEADO. O Bling recusou uma devolucao da GOOD com
        // "E necessario preencher corretamente o campo Telefone" DUAS vezes
        // (fone e celular): o valor do cadastro ia cru, e formato que ele nao
        // aceita (com DDI, sem DDD, com lixo) trava a emissao inteira.
        //
        // NAO invento numero: telefone falso entraria no cadastro do cliente
        // no Bling e viraria dado errado permanente. O que faco e limpar e
        // formatar o que EXISTE; se nao der pra formar um telefone valido,
        // mando VAZIO — o campo nao e obrigatorio na NF-e, e vazio e honesto.
        entry('fone',           leaf(telefoneBR(contato.telefone))) +
        entry('celular',        leaf(telefoneBR(contato.celular))) +
        entry('dataNascimento', leaf(contato.dataNascimento || '')) +
      '</xjxobj>';

      return '<xjxobj>' +
        entry('produtos', produtosXml) +
        entry('contato', contatoXml) +
        entry('idNaturezaOperacao', leaf(p.fixos.idNaturezaOperacao)) +
        entry('idEmpresaControl', leaf(p.fixos.idEmpresaControl)) +
      '</xjxobj>';
    }
    // Le a resposta como JSON; se vier HTML/login, devolve { __erro }
    async function lerJson(resp, contexto) {
      const text = await resp.text();
      try {
        return JSON.parse(text);
      } catch (e) {
        if (text.indexOf('<html') !== -1 || text.toLowerCase().indexOf('login') !== -1) {
          return { __erro: 'Sessao Bling expirada (' + contexto + '). Faca login no Bling nesta aba e tente de novo.' };
        }
        return { __erro: 'Resposta inesperada do Bling (' + contexto + '): ' + text.slice(0, 160) };
      }
    }
    // Procura um token JWT guardado pela pagina (localStorage/sessionStorage)
    function acharTokenGuardado() {
      try {
        const fontes = [window.localStorage, window.sessionStorage];
        for (const st of fontes) {
          for (let i = 0; i < st.length; i++) {
            const k = st.key(i);
            if (!k) continue;
            if (/token|jwt|auth/i.test(k)) {
              const v = st.getItem(k);
              if (v && /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\./.test(v.trim())) return v.trim();
            }
          }
        }
      } catch (e) { /* sem acesso; segue sem token */ }
      return null;
    }
    // So os NOMES das chaves que parecem token (pra diagnostico, sem valores)
    function listarChavesToken() {
      try {
        const nomes = [];
        [window.localStorage, window.sessionStorage].forEach(function (st) {
          for (let i = 0; i < st.length; i++) {
            const k = st.key(i);
            if (k && /token|jwt|auth|bearer/i.test(k)) nomes.push(k);
          }
        });
        return nomes.length ? nomes.join(', ') : '(nenhuma)';
      } catch (e) { return '(erro ao ler)'; }
    }

    // ---------- PASSO 1: obter dados da devolucao ----------
    // O Bling exige "carimbos" (cabecalhos) que o fetch puro nao poe.
    // Tenta em cascata e memoriza o modo que funcionou pros POSTs.
    const urlDados = '/Api/v3/nfe/' + encodeURIComponent(p.idNFOriginal) +
      '/obter-dados-devolucao/' + encodeURIComponent(p.idLoja);

    const tentativas = [];
    // Modo REVISAO: o cracha descoberto (x-api-revision) fixo - 1a da fila.
    // Fiel a captura real: o fetch do Bling manda Accept + x-api-revision.
    tentativas.push({
      nome: 'revisao',
      headers: { 'Accept': '*/*', 'x-api-revision': (p.apiRevision || '3.1.0'), 'X-GD-Bridge': '1' },
      referrer: null,
    });
    // Modo ESPELHO: usa os cabecalhos exatos capturados do proprio Bling
    if (p.espelho && p.espelho.headers) {
      tentativas.push({ nome: 'espelho', headers: p.espelho.headers, referrer: p.espelho.referrer || null });
    }
    // Marcador pra o espiao nao capturar nossas proprias tentativas
    tentativas.push({ nome: 'ajax',    headers: { 'Accept': '*/*', 'X-Requested-With': 'XMLHttpRequest', 'X-GD-Bridge': '1' }, referrer: null });
    tentativas.push({ nome: 'simples', headers: { 'Accept': '*/*', 'X-GD-Bridge': '1' }, referrer: null });
    const tokenPagina = acharTokenGuardado();
    if (tokenPagina) {
      tentativas.push({
        nome: 'bearer',
        headers: { 'Accept': '*/*', 'X-Requested-With': 'XMLHttpRequest', 'Authorization': 'Bearer ' + tokenPagina, 'X-GD-Bridge': '1' },
        referrer: null,
      });
    }

    let r1 = null;
    let headersBase = { 'Accept': '*/*' };
    let refBase = null;
    let modoHttp = null;
    const falhas = [];
    let diag = '';
    let viuNaoAutenticado = false;   // 2.1.4: algum corpo de recusa disse UNAUTHENTICATED
    for (const t of tentativas) {
      const resp = await fetch(urlDados, {
        method: 'GET',
        credentials: 'include',
        headers: t.headers,
        referrer: t.referrer || 'about:client',
      });
      if (resp.ok) {
        r1 = resp;
        headersBase = t.headers;
        refBase = t.referrer || null;
        modoHttp = t.nome;
        break;
      }
      falhas.push(t.nome + '=HTTP ' + resp.status);
      // 2.1.4 (Codex): leio o corpo de TODAS as recusas — a 1a pode vir generica
      // (HTML, vazio) e so a 3a dizer UNAUTHENTICATED. `diag` continua sendo
      // a 1a (pro texto); o flag de "nao autenticado" acumula de qualquer uma.
      try {
        const ct = resp.headers.get('content-type') || '?';
        const corpoCompleto = await resp.text();   // INTEIRO: o UNAUTHENTICATED pode vir depois dos 120 chars do diag
        const corpo = corpoCompleto.slice(0, 120).replace(/\s+/g, ' ');
        // 2.1.4 (Codex): o corpo cru pode vir com o escape JSON literal ("n\\u00e3o autenticado") — casa tambem
        if (/UNAUTHENTICATED|n(?:\\u00e3|[a\u00e3])o autenticad/i.test(corpoCompleto)) viuNaoAutenticado = true;
        if (!diag) diag = ' | 1a recusa: [' + ct + '] ' + corpo;
      } catch (e) { if (!diag) diag = ''; }
    }
    if (!r1) {
      // ⚠️ 2.1.4 - "NAO AUTENTICADO" E "NAO ESTA LOGADO". O dono viu (01/10) a
      // mensagem tecnica inteira — 4 tentativas, 19 cabecalhos, 4 causas
      // possiveis — quando a causa era uma so: ele nao estava logado no Bling
      // naquele navegador. Logou, tentou de novo, emitiu. O Bling ja dizia
      // exatamente isso (401 + UNAUTHENTICATED) e a mensagem escondia. Agora a
      // primeira linha e a causa; o diagnostico tecnico vem depois, pra quando
      // NAO for isso.
      const todas401 = falhas.length > 0 && falhas.every((f) => /=HTTP 401$/.test(f));
      if (todas401 && viuNaoAutenticado) {
        // 2.1.4 (Codex): o CODIGO ESTAVEL e o que viaja ate o painel (a mensagem
        // interna copia ok/resultado/erro/codigo; _eF.codigo e o sendResponse ja
        // o propagam). Um campo novo aqui morreria no 1o embrulho.
        return {
          ok: false,
          codigo: 'NAO_LOGADO',
          erro: '\u26a0\ufe0f VOCE NAO ESTA LOGADO NO BLING NESTE NAVEGADOR. Abra o Bling em outra aba, faca login na conta desta empresa e clique em Gerar NF de novo.'
            + ' (O Bling respondeu 401 "usuario nao autenticado" em todas as tentativas' + diag + ')',
        };
      }
      const temEspelho = !!(p.espelho && p.espelho.headers);
      const orientacao = temEspelho
        ? ' Nem copiando os cabecalhos exatos do Bling funcionou (cabecalhos capturados: ' + p.espelho.nomes + ').'
        : ' AINDA SEM O CRACHA: nesta MESMA aba do Bling, clique nos 3 pontinhos de qualquer NF -> "Gerar devolucao" (pode cancelar o popup) e depois clique de novo em Criar rascunho no painel - eu copio o cracha sozinho e uso.';
      return {
        ok: false,
        erro: 'Bling recusou o obter-dados em ' + urlDados +
          ' (tentativas: ' + falhas.join(' | ') + ').' +
          orientacao + diag +
          ' Chaves de token na pagina: ' + listarChavesToken() + '.',
      };
    }
    console.log('[Bridge/pagina] obter-dados OK no modo:', modoHttp);
    const j1 = await lerJson(r1, 'obter-dados');
    if (j1.__erro) return { ok: false, erro: j1.__erro };

    const dados = j1 && j1.data;
    if (!dados) return { ok: false, erro: 'obter-dados-devolucao veio sem campo "data".' };

    /* 2.1.65 (29/12/2026, Codex A326) - A NOTA QUE RESPONDEU TEM QUE SER A NOTA PEDIDA. O `dadosNota.id` da resposta e o 1o
       argumento do salvar; se um dia o Bling respondesse com outra nota, a devolucao sairia DELA. Nas duas respostas reais
       guardadas (capturas do dono na conta da GOOD, com e sem devolucao) o id que volta e o mesmo do endereco pedido e o
       `devolucaoExistente` vem sempre escrito, true ou false. Entao: outro id, ou sem o sim/nao, e ZERO gravacao.
       (O texto da recusa nao pode ter "ja possui devolucao": o painel le essa frase como o JA_EXISTE.) */
    const dadosNota = dados.dadosNota || {};
    const idNotaVenda = dadosNota.id == null ? '' : String(dadosNota.id).trim();
    if (idNotaVenda && idNotaVenda !== String(p.idNFOriginal).trim()) {
      return { ok: false, erro: 'O Bling respondeu com OUTRA nota: foi pedida a de id ' + String(p.idNFOriginal).trim() + ' e veio a de id ' + idNotaVenda
        + (dadosNota.numero ? ' (numero ' + dadosNota.numero + ')' : '') + '. Nada foi criado. Recarregue a aba do Bling (F5) e tente de novo.' };
    }

    // ---------- PASSO 2: anti-duplicata ----------
    if (dados.devolucaoExistente === true) {
      return { ok: false, codigo: 'JA_EXISTE', erro: 'Esta NF ja possui devolucao efetuada no Bling. Nada foi criado (protecao anti-duplicata).' };
    }
    if (dados.devolucaoExistente !== false) {
      return { ok: false, erro: 'O Bling nao informou se esta nota tem ou nao uma devolucao. Nada foi criado, pra nao sair em dobro. Abra a nota no Bling e confira;'
        + ' se nao houver devolucao, tente de novo.' };
    }

    // ═══════════════════════════════════════════════════════════════
    // b322 - IDS FISCAIS SAEM DA PROPRIA CONTA LOGADA, quando ela informa.
    //
    // O erro real na AMB (19/08): o Bling recusou o salvar com
    //   "Essa nota fiscal parece nao pertencer a essa conta"
    //   + "O CFOP () do item ... nao e um CFOP valido"
    // Os dois juntos sao a assinatura de idEmpresaControl/natureza de OUTRA
    // conta: o Bling nao acha a empresa, nao resolve o CFOP da natureza e
    // reclama das duas coisas.
    //
    // A origem: o `idEmpresaControl` da AMB era um numero que ficou como
    // "padrao do codigo" sem nunca ter sido confirmado NA CONTA DELA — a
    // sonda da b282 mostrou que `/empresas` da 404 na API v3, entao nao havia
    // como validar por la. Era um chute herdado.
    //
    // Mas o proprio `obter-dados-devolucao` responde DENTRO da conta logada.
    // Se ele traz esses ids, eles sao a verdade — melhor que env, melhor que
    // padrao, e funciona pra qualquer empresa nova sem configurar nada.
    const idEmpresaDaConta = String(
      dados.idEmpresaControl || dados.idEmpresa ||
      (dados.dadosNota && (dados.dadosNota.idEmpresaControl || dados.dadosNota.idEmpresa)) || ''
    ).trim();
    const idNaturezaDaConta = String(
      dados.idNaturezaOperacao ||
      (dados.dadosNota && dados.dadosNota.idNaturezaOperacao) || ''
    ).trim();
    /* 2.1.19 (P1-06, Codex) - A ABA DO BLING TEM QUE SER DA EMPRESA PEDIDA. A extensao pega a primeira aba do Bling
       que acha; o dono isola por navegador (um por empresa), mas se a aba logada for de OUTRA conta, o id que ela
       informa difere do id que o servidor deu pra empresa pedida — e ate aqui o da conta vencia em silencio (b322) e
       a NF sairia na empresa errada. Divergencia = RECUSA, com os dois ids. */
    if (idEmpresaDaConta && p.fixos && p.fixos.idEmpresaControl && String(p.fixos.idEmpresaControl) !== idEmpresaDaConta) {
      return { ok: false, erro: 'A aba do Bling esta logada em OUTRA empresa: a conta logada informa idEmpresaControl '
        + idEmpresaDaConta + ', mas a devolucao e da empresa "' + (p.empresa || '?') + '" (id ' + p.fixos.idEmpresaControl
        + ', do servidor). Nada foi criado. Abra o Bling da empresa certa neste navegador e tente de novo.' };
    }
    if (idEmpresaDaConta) {
      console.log('[Bridge/pagina] idEmpresaControl veio da conta logada:', idEmpresaDaConta);
      p.fixos = Object.assign({}, p.fixos, { idEmpresaControl: idEmpresaDaConta });
    }
    if (idNaturezaDaConta) {
      console.log('[Bridge/pagina] idNaturezaOperacao veio da conta logada:', idNaturezaDaConta);
      p.fixos = Object.assign({}, p.fixos, { idNaturezaOperacao: idNaturezaDaConta });
    }
    p.__origemIds = {
      empresa: idEmpresaDaConta ? 'conta_logada' : 'servidor',
      natureza: idNaturezaDaConta ? 'conta_logada' : 'servidor',
    };

    const itens = dados.itens || {};
    if (Object.keys(itens).length === 0) {
      return { ok: false, erro: 'A NF nao retornou itens pra devolucao.' };
    }
    // v1.4.3: o painel pode escolher o deposito (Geral/DEFEITOS/etc);
    // sem escolha, vale o padrao da NF (Geral)
    const idDeposito = (p.idDepositoEscolhido && String(p.idDepositoEscolhido).trim() !== '')
      ? String(p.idDepositoEscolhido).trim()
      : dadosNota.idDeposito;
    if (!idNotaVenda) return { ok: false, erro: 'obter-dados-devolucao nao trouxe dadosNota.id' };

    // ---------- PASSO 3: montar XML e salvar (cria a nota) ----------
    const xml = montarXmlDevolucao(itens, dados.contato || {});
    const bodySalvar =
      'xajax=salvarNotaDevolucao' +
      '&xajaxr=' + Date.now() +
      '&xajaxargs[]=' + encodeURIComponent(idNotaVenda) +
      '&xajaxargs[]=' + encodeURIComponent(xml) +
      '&xajaxargs[]=true';

    const r3 = await fetch('/services/notas.fiscais.server.php?f=salvarNotaDevolucao', {
      method: 'POST',
      credentials: 'include',
      headers: Object.assign({}, headersBase, {
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-Requested-With': 'XMLHttpRequest',
      }),
      referrer: refBase || 'about:client',
      body: bodySalvar,
    });
    if (!r3.ok) {
      return { ok: false, erro: 'Bling respondeu HTTP ' + r3.status + ' (salvar devolucao).' };
    }
    const salvo = await lerJson(r3, 'salvar devolucao');
    if (salvo.__erro) return { ok: false, erro: salvo.__erro };

    if (!salvo.idNotaDevolucao) {
      if (salvo && salvo.errors && salvo.errors.length) {
        // b322 - dizer QUAIS ids foram usados e DE ONDE vieram. Sem isso, o
        // "nao pertence a essa conta" e um beco sem saida: a tela nao mostra o
        // numero que o Bling recusou, e ninguem sabe se veio da conta, do
        // servidor ou de um padrao velho.
        const usados = ' | IDs usados -> empresa: ' + String((p.fixos && p.fixos.idEmpresaControl) || '(vazio)')
          + ' (' + ((p.__origemIds && p.__origemIds.empresa) || '?') + ')'
          + ', natureza: ' + String((p.fixos && p.fixos.idNaturezaOperacao) || '(vazio)')
          + ' (' + ((p.__origemIds && p.__origemIds.natureza) || '?') + ')';
        return { ok: false, erro: 'Bling recusou o salvar: ' + JSON.stringify(salvo.errors).slice(0, 300) + usados };
      }
      return { ok: false, erro: 'Bling nao retornou idNotaDevolucao: ' + JSON.stringify(salvo).slice(0, 300) };
    }

    const idNotaDevolucao = salvo.idNotaDevolucao;
    const numero = (salvo.dadosEmissao && salvo.dadosEmissao.numero) || null;

    // Se NAO for pra emitir, para aqui (fica como rascunho, situacao 1)
    if (!p.emitir) {
      return {
        ok: true,
        resultado: {
          idNotaDevolucao: idNotaDevolucao,
          numero: numero,
          situacao: (salvo.dadosEmissao && salvo.dadosEmissao.situacao) || '1',
          emitida: false,
          idDeposito: idDeposito || null,
        },
      };
    }

    // ---------- PASSO 4: emitir no SEFAZ ----------
    /* Codex #236 r5 (P1): a partir do salvar a nota existe — TODO caminho de falha daqui em
       diante carrega o rascunho (inclusive este, que rodava antes da declaracao). */
    const _rascunho = { idNotaDevolucao: idNotaDevolucao, numero: numero, emitida: false, situacao: '1' };
    if (!idDeposito) {
      return { ok: false, erro: 'Nao foi possivel emitir: idDeposito ausente nos dados da NF.', resultado: _rascunho };
    }
    /* Codex #239 r3 (P1): excecao de REDE na emissao (fetch rejeitado) caia no catch generico
       la fora, que nao enxerga o _rascunho — RASCUNHO_CRIADO virava FALHA sem id. O try aqui
       garante que qualquer estouro pos-salvar carrega o rascunho na resposta. */
    try {
    const bodyEmitir =
      'xajax=emitirNotaDevolucaoCertificadoArmazenado' +
      '&xajaxr=' + Date.now() +
      '&xajaxargs[]=' + encodeURIComponent(idNotaDevolucao) +
      '&xajaxargs[]=' + encodeURIComponent(idDeposito);

    const r4 = await fetch('/services/notas.fiscais.server.php?f=emitirNotaDevolucaoCertificadoArmazenado', {
      method: 'POST',
      credentials: 'include',
      headers: Object.assign({}, headersBase, {
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-Requested-With': 'XMLHttpRequest',
      }),
      referrer: refBase || 'about:client',
      body: bodyEmitir,
    });
    if (!r4.ok) {
      return { ok: false, erro: 'Bling respondeu HTTP ' + r4.status + ' (emitir devolucao).', resultado: _rascunho };
    }
    const emissao = await lerJson(r4, 'emitir devolucao');
    if (emissao.__erro) return { ok: false, erro: emissao.__erro, resultado: _rascunho };

    if (emissao.situacao !== 2) {
      const erroMsg = emissao.erros || emissao.mensagem || JSON.stringify(emissao).slice(0, 300);
      return { ok: false, erro: 'SEFAZ nao autorizou (situacao ' + emissao.situacao + '): ' + erroMsg, resultado: Object.assign({}, _rascunho, { situacao: String(emissao.situacao || '1') }) };
    }

    return {
      ok: true,
      resultado: {
        idNotaDevolucao: idNotaDevolucao,
        numero: numero,
        situacao: String(emissao.situacao),
        emitida: emissao.situacao === 2,
        mensagem: emissao.mensagem || '',
        idDeposito: idDeposito,
      },
    };
    } catch (eEm) {
      return { ok: false, erro: 'Falha na emissao: ' + ((eEm && eEm.message) ? eEm.message : String(eEm)), resultado: _rascunho };
    }
  }

  // Roda e devolve o resultado por MENSAGEM (canal que nao congela)
  rodar()
    .catch(function (e) {
      return { ok: false, erro: (e && e.message) ? e.message : String(e) };
    })
    .then(function (resp) {
      try {
        chrome.runtime.sendMessage({
          tipo: 'BLING_DEVOLUCAO_RESULTADO_PAGINA',
          execId: p.execId,
          ok: resp.ok,
          resultado: resp.resultado,
          erro: resp.erro,
          codigo: resp.codigo,   /* PR #239: sem isto o JA_EXISTE da aba caia como FALHA no background */
        });
      } catch (e) { /* extensao recarregada no meio; nada a fazer */ }
    });

  return true; // resposta imediata; o resultado real vem por mensagem
}

// Log de instalacao (aparece em edge://extensions/ -> service worker)
chrome.runtime.onInstalled.addListener(() => {
  console.log('[GOOD Devolucoes Bridge] v1.4.3 instalada com sucesso');
});

/* Codex #236 r6: re-tenta os registros de rascunho que falharam (401/500) — chamada no load
   do worker (o MV3 acorda em qualquer evento) e apos cada falha, com espera. Cada item so
   sai da fila quando o servidor CONFIRMAR (2xx com `ok: true` no corpo); apos 7 dias para de insistir, e a pendencia
   fica na lista pro painel (vincular manualmente). */
async function drenarRegPendentes(esperaMs) {
  if (esperaMs) await new Promise(r => setTimeout(r, esperaMs));
  /* Codex #904 (P2): a drenagem e uma mutacao da fila como as outras — passa pela mesma corrente. Os PUTs rodam
     dentro dela (serializados com enfileirar/limpar), e so o que FALHOU volta pra fila; o que entrou durante a
     drenagem e preservado porque a leitura e a gravacao sao o mesmo passo. */
  try {
    await mutarFila(async (fila) => {
      if (!fila.length) return fila;
      const resto = [];
      for (const it of fila) {
        /* 7 dias: para de insistir SOZINHA — mas a pendencia FICA (2.1.34, A325: antes era jogada fora, e a NF ficava no
           Bling sem card e sem aviso). O painel da empresa dela continua mostrando e tentando gravar a cada abertura. */
        if (Date.now() - (it.quando || 0) > 604800000) { resto.push(it); continue; }
        try {
          const pref = prefixoDaEmpresa(it.empresa);   // 2.1.19: por empresa; desconhecida fica na fila (vinculo manual)
          if (pref === null) throw new Error('empresa sem area de registro: ' + chaveDaEmpresa(it.empresa));
          const r = await fetch(API_SISTEMA + pref + '/api/admin/registrar-devolucao-gerada/' + encodeURIComponent(it.devolucaoId), {
            method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ nf_devolucao_id_bling: it.id, nf_devolucao_numero: it.numero }),
          });
          await exigirRegistroConfirmado(r);   // 2.1.34 (A324): so sai da fila com `ok: true` no corpo
          console.log('[Bridge] pendencia de registro resolvida:', it.devolucaoId);
        } catch (e) { resto.push(Object.assign({}, it, { erro: String((e && e.message) || e).slice(0, 300) })); }
      }
      return resto;
    });
  } catch (e) { /* sem storage */ }
}
drenarRegPendentes(0);

// ============================================================
// 2.1.24 (29/11) - OCORRENCIA NO HISTORICO DO PEDIDO DE VENDA DO BLING
// Pedido do dono: depois de tratar a nota de uma venda cancelada pelo checkout, o historico do pedido no Bling ganha
// "OK - NF 131189 cancelada - pedido 125573 - via Checkout Offline". A API oficial nao tem isso; a tela tem: a janela
// "Ocorrencias" do pedido grava pela chamada xajax adicionarOcorrenciaVenda (capturada pelo dono em 29/11, pedido 125646):
//   POST /services/vendas.server.php?f=adicionarOcorrenciaVenda
//   xajax=#services\vendas\#adicionarOcorrenciaVenda  xajaxr=<ms>
//   xajaxargs[]=<xjxobj> idOrigem, data dd/mm/aaaa, hora hh:mm, ocorrencia, situacao <xjxobj> id/valor/nome, enviarEmail..undefined </xjxobj>
//   xajaxargs[]=true
//   resposta: { "ocorrencias": [ { data, hora, ocorrencia, usuario, situacao: { id, nome }, id } ] }
// So ANOTA (nao troca a situacao) e so na situacao "Cancelado" PADRAO do Bling (id 12 / valor 2, a da captura): o pedido
// ja esta nela. Situacao personalizada fica de fora - o "valor" dela nao foi visto, e chute aqui mudaria o pedido.
// Roda DENTRO de uma aba do www.bling.com.br (a sessao do dono), sem ativar a aba. "Anotou" = a resposta traz a
// ocorrencia com o MESMO texto e a mesma situacao; qualquer outra coisa e "nao anotou", com o motivo.
// ============================================================
const OCORR_SITUACOES = { 12: { id: 12, valor: 2, nome: 'Cancelado' } };
const OCORR_URL = '/services/vendas.server.php?f=adicionarOcorrenciaVenda';
const OCORR_PRAZO_MS = 25000;
function ocorrXjx(v) { return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
/* data e hora de Sao Paulo (a do Bling), seja qual for o fuso do computador */
function ocorrDataHora(agoraMs) {
  const partes = {};
  try {
    new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
      .formatToParts(new Date(agoraMs)).forEach((p) => { partes[p.type] = p.value; });
  } catch (e) { return null; }
  if (!partes.day || !partes.month || !partes.year || partes.hour == null || !partes.minute) return null;
  return { data: partes.day + '/' + partes.month + '/' + partes.year, hora: (partes.hour === '24' ? '00' : partes.hour) + ':' + partes.minute };
}
function ocorrCorpo(idPedido, texto, sit, agoraMs) {
  const dh = ocorrDataHora(agoraMs);
  if (!dh) return null;
  const e = (k, v) => '<e><k>' + k + '</k><v>' + v + '</v></e>';
  const obj = '<xjxobj>' + e('idOrigem', ocorrXjx(idPedido)) + e('data', dh.data) + e('hora', dh.hora) + e('ocorrencia', ocorrXjx(texto)) +
    e('situacao', '<xjxobj>' + e('id', sit.id) + e('valor', sit.valor) + e('nome', ocorrXjx(sit.nome)) + '</xjxobj>') +
    e('enviarEmail', 'undefined') + e('assunto', 'undefined') + e('mensagem', 'undefined') + e('enviarEmailVendedor', 'undefined') + '</xjxobj>';
  return 'xajax=' + encodeURIComponent('#services\\vendas\\#adicionarOcorrenciaVenda') + '&xajaxr=' + agoraMs +
    '&xajaxargs[]=' + encodeURIComponent(obj) + '&xajaxargs[]=true';
}
/* a resposta do Bling diz que a ocorrencia ENTROU? → { ok, codigo?, erro? } */
function ocorrLerResposta(status, texto, esperado) {
  const t = String(texto == null ? '' : texto);
  if (status !== 200) return { ok: false, codigo: 'FALHA', erro: 'o Bling respondeu ' + (status || 'nada') };
  let d = null; try { d = JSON.parse(t); } catch (e) { d = null; }
  if (!d || typeof d !== 'object') return { ok: false, codigo: /login|senha|entrar/i.test(t.slice(0, 3000)) ? 'NAO_LOGADO' : 'FALHA', erro: /login|senha|entrar/i.test(t.slice(0, 3000)) ? 'o Bling desta aba nao esta logado' : 'o Bling respondeu algo que nao e a lista de ocorrencias' };
  if (Array.isArray(d.errors) && d.errors.length) return { ok: false, codigo: 'FALHA', erro: 'o Bling recusou: ' + String(d.errors[0] && (d.errors[0].message || d.errors[0].msg) || d.errors[0]).slice(0, 160) };
  if (!Array.isArray(d.ocorrencias)) return { ok: false, codigo: 'FALHA', erro: 'o Bling nao devolveu a lista de ocorrencias' };
  const limpa = (x) => String(x == null ? '' : x).replace(/\s+/g, ' ').trim();
  const achou = d.ocorrencias.some((o) => o && limpa(o.ocorrencia) === limpa(esperado.texto) && o.situacao && String(o.situacao.id) === String(esperado.situacaoId));
  return achou ? { ok: true } : { ok: false, codigo: 'FALHA', erro: 'o Bling respondeu, mas a ocorrencia nao apareceu no historico' };
}
/* a aba do www.bling.com.br que vai fazer a chamada (acordada; NAO e ativada - so le e grava pela sessao dela) */
async function ocorrAcharAba() {
  let tabs = [];
  try { tabs = await chrome.tabs.query({ url: 'https://www.bling.com.br/*' }); } catch (e) { tabs = []; }
  const vivas = (tabs || []).filter((t) => t && !t.discarded && t.id != null);
  return vivas.find((t) => t.status === 'complete') || vivas[0] || null;
}
/* RODA NA ABA DO BLING (auto-contida) */
async function ocorrenciaNaPagina(p) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const tm = ctl ? setTimeout(() => ctl.abort(), p.prazoMs) : null;
  try {
    const r = await fetch(p.url, { method: 'POST', credentials: 'include', signal: ctl ? ctl.signal : undefined,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest' }, body: p.corpo });
    return { status: r.status, texto: (await r.text()).slice(0, 300000) };
  } catch (e) { return { status: 0, texto: '', erro: String((e && e.message) || e).slice(0, 160) }; }
  finally { if (tm) clearTimeout(tm); }
}
async function adicionarOcorrencia(payload) {
  const p = payload || {};
  const idPedido = String(p.idPedido == null ? '' : p.idPedido).trim();
  const texto = String(p.texto == null ? '' : p.texto).replace(/\s+/g, ' ').trim();
  if (!/^\d{6,20}$/.test(idPedido)) return { ok: false, codigo: 'FALHA', erro: 'pedido do Bling invalido' };
  if (!texto || texto.length > 200) return { ok: false, codigo: 'FALHA', erro: 'texto da ocorrencia vazio ou comprido demais' };
  const sit = OCORR_SITUACOES[Number(p.situacaoId)];
  if (!sit) return { ok: false, codigo: 'SITUACAO', erro: 'o pedido esta numa situacao de cancelamento personalizada - nao anoto por aqui' };
  const corpo = ocorrCorpo(idPedido, texto, sit, Date.now());
  if (!corpo) return { ok: false, codigo: 'FALHA', erro: 'nao consegui montar a data e a hora' };
  const tab = await ocorrAcharAba();
  if (!tab) return { ok: false, codigo: 'SEM_ABA', erro: 'nenhuma aba do www.bling.com.br aberta (e acordada) neste navegador' };
  let res = null;
  try {
    res = await Promise.race([
      chrome.scripting.executeScript({ target: { tabId: tab.id }, func: ocorrenciaNaPagina, args: [{ url: OCORR_URL, corpo, prazoMs: OCORR_PRAZO_MS }] }),
      new Promise((ok) => setTimeout(() => ok('PRAZO'), OCORR_PRAZO_MS + 5000)),
    ]);
  } catch (e) { return { ok: false, codigo: 'FALHA', erro: 'nao consegui rodar na aba do Bling: ' + String((e && e.message) || e).slice(0, 120) }; }
  if (res === 'PRAZO') return { ok: false, codigo: 'TIMEOUT', erro: 'a aba do Bling nao respondeu a tempo' };
  const r = Array.isArray(res) && res[0] ? res[0].result : null;
  if (!r) return { ok: false, codigo: 'FALHA', erro: 'a aba do Bling nao devolveu resposta' };
  if (r.erro && !r.status) return { ok: false, codigo: 'FALHA', erro: 'o Bling nao respondeu (' + r.erro + ')' };
  return ocorrLerResposta(r.status, r.texto, { texto, situacaoId: sit.id });
}

// ============================================================
// 2.1.27 (11/12) - CANCELAR A NF-e NO BLING (o botao "🚫 Cancelar NF (Toolbox)" dos avisos de venda cancelada do checkout)
// Pedido do dono: "Pq vc nao faz um botao atalho q caça a nf ... e depois cancelar no bling?". A API oficial nao cancela
// nota; a tela cancela por DUAS chamadas xajax (capturadas pelo dono em 11/12, NF 006780 da AMB):
//   1. POST /services/notas.fiscais.server.php?f=getEnvelopeCancelamento
//      xajax=getEnvelopeCancelamento  xajaxr=<ms>  xajaxargs[]=<id da nota>  xajaxargs[]=<justificativa>
//      resposta: <xjx><cmd n="js"><![CDATA[callbackJaAssinadoCancelamento(<id>, '<evento ...>…</evento>', '', false)]]></cmd></xjx>
//      (o evento de cancelamento, ja ASSINADO pelo certificado guardado no Bling)
//   2. POST /services/notas.fiscais.server.php?f=cancelarNFe
//      xajax=cancelarNFe  xajaxr=<ms>  xajaxargs[]=<id da nota>  xajaxargs[]=<o evento em base64>  xajaxargs[]=false
//      resposta: { "sucesso": true, "erros": [], "xml": "<retEvento>…<cStat>135</cStat>…<nProt>…</nProt>…", "data": "…" }
// Cancelou = sucesso true e cStat 135 (ou 155: homologado fora do prazo). O envelope so segue se for o de CANCELAMENTO
// (110111) DESTA nota com ESTA justificativa. Roda DENTRO de uma aba do www.bling.com.br (a sessao do dono), sem ativar a
// aba. Quem decide se pode cancelar (a venda cancelada, a nota dela, sem envio, menos de 24 h) e o servidor do checkout,
// antes; quem confirma que cancelou e o servidor, depois (le a nota no Bling pela API). O envelope e o certificado nunca
// saem da aba: a resposta daqui so diz o que aconteceu.
// ============================================================
const CANC_ENVELOPE_URL = '/services/notas.fiscais.server.php?f=getEnvelopeCancelamento';
const CANC_URL = '/services/notas.fiscais.server.php?f=cancelarNFe';
const CANC_PRAZO_MS = 40000;
/* a justificativa como a SEFAZ aceita: sem acento, so letras, numeros e pontuacao simples, de 15 a 255 → texto | null */
function cancJustificativa(t) {
  const s = String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 .,;:()/-]/g, ' ').replace(/\s+/g, ' ').trim();
  return s.length >= 15 && s.length <= 255 ? s : null;
}
/* RODA NA ABA DO BLING (auto-contida): o envelope, e so ele certo, o cancelamento → o que aconteceu, sem o envelope */
async function cancelarNaPagina(p) {
  const corpo = (f, args) => 'xajax=' + f + '&xajaxr=' + Date.now() + args.map((a) => '&xajaxargs[]=' + encodeURIComponent(a)).join('');
  const post = async (url, body) => {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const tm = ctl ? setTimeout(() => ctl.abort(), p.prazoMs) : null;
    try {
      const r = await fetch(url, { method: 'POST', credentials: 'include', signal: ctl ? ctl.signal : undefined,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest' }, body });
      return { status: r.status, texto: String(await r.text()) };
    } catch (e) { return { status: 0, texto: '', erro: String((e && e.message) || e).slice(0, 160) }; }
    finally { if (tm) clearTimeout(tm); }
  };
  const login = (t) => /login|senha|entrar/i.test(String(t).slice(0, 3000));
  const env = await post(p.urlEnvelope, corpo('getEnvelopeCancelamento', [p.idNota, p.justificativa]));
  if (env.status !== 200) return { etapa: 'envelope', status: env.status, erro: env.erro || null };
  const m = /callbackJaAssinadoCancelamento\(\s*(\d+)\s*,\s*'(<evento[\s\S]*?<\/evento>)'/.exec(env.texto);
  if (!m) return { etapa: 'envelope', status: 200, login: login(env.texto), amostra: env.texto.replace(/<(X509Certificate|SignatureValue|DigestValue)>[\s\S]*?<\/\1>/g, '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, ' $1 ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200) };
  const ev = m[2];
  const just = (/<xJust>([\s\S]*?)<\/xJust>/.exec(ev) || [])[1], tp = (/<tpEvento>(\d+)<\/tpEvento>/.exec(ev) || [])[1], ch = (/<chNFe>(\d{44})<\/chNFe>/.exec(ev) || [])[1];
  if (m[1] !== String(p.idNota) || tp !== '110111' || !ch || String(just == null ? '' : just).trim() !== p.justificativa || ev.indexOf('\\') >= 0) return { etapa: 'envelope', status: 200, estranho: true };
  const b64 = btoa(unescape(encodeURIComponent(ev)));
  const c = await post(p.urlCancelar, corpo('cancelarNFe', [p.idNota, b64, 'false']));
  return { etapa: 'cancelar', status: c.status, erro: c.erro || null, texto: c.texto.slice(0, 20000), chave: ch };
}
/* o que a aba contou → { ok, codigo?, erro?, cstat?, protocolo?, nada_enviado? }. "nada_enviado": parou ANTES de pedir o
   cancelamento (a nota segue como estava). Depois do pedido sem resposta clara: TALVEZ (o servidor do checkout confere). */
function cancLerResultado(r) {
  if (!r) return { ok: false, codigo: 'TALVEZ', erro: 'a aba do Bling nao devolveu resposta (pode ter pedido o cancelamento)' };   /* (Codex #1229: sem o resultado, nao da pra saber se o pedido saiu) */
  if (r.etapa === 'envelope') {
    const base = { ok: false, codigo: 'FALHA', nada_enviado: true };
    if (r.status === 0) return Object.assign(base, { erro: 'o Bling nao respondeu (' + (r.erro || 'sem rede') + ')' });
    if (r.status !== 200) return Object.assign(base, { erro: 'o Bling respondeu ' + r.status + ' ao preparar o cancelamento' });
    if (r.estranho) return Object.assign(base, { erro: 'o Bling devolveu um envelope de cancelamento diferente do pedido — nada foi enviado' });
    if (r.login) return Object.assign(base, { codigo: 'NAO_LOGADO', erro: 'o Bling desta aba nao esta logado' });
    return Object.assign(base, { erro: 'o Bling nao preparou o cancelamento' + (r.amostra ? ': ' + r.amostra : '') });
  }
  if (r.status !== 200) return { ok: false, codigo: 'TALVEZ', erro: 'o pedido de cancelamento saiu e o Bling ' + (r.status ? 'respondeu ' + r.status : 'nao respondeu' + (r.erro ? ' (' + r.erro + ')' : '')) };
  let d = null; try { d = JSON.parse(r.texto); } catch (e) { d = null; }
  if (!d || typeof d !== 'object') return { ok: false, codigo: 'TALVEZ', erro: 'o pedido de cancelamento saiu e a resposta do Bling nao veio legivel' };
  const xml = String(d.xml == null ? '' : d.xml), cstat = (/<cStat>(\d+)<\/cStat>/.exec(xml) || [])[1] || null, motivo = (/<xMotivo>([^<]*)<\/xMotivo>/.exec(xml) || [])[1] || '';
  const protocolo = (/<nProt>(\d+)<\/nProt>/.exec(xml) || [])[1] || null;
  if (d.sucesso === true && (cstat === '135' || cstat === '155')) return { ok: true, cstat, protocolo };
  const erros = Array.isArray(d.erros) ? d.erros.map((e) => (e && typeof e === 'object' ? (e.mensagem || e.message || e.msg || JSON.stringify(e)) : String(e))).filter(Boolean) : [];
  return { ok: false, codigo: 'RECUSADA', cstat, erro: 'o cancelamento foi recusado' + (cstat ? ' (' + cstat + (motivo ? ' — ' + motivo : '') + ')' : '') + (erros.length ? ': ' + erros.join('; ').slice(0, 200) : '') };
}
async function cancelarNF(payload) {
  const p = payload || {};
  const idNota = String(p.idNota == null ? '' : p.idNota).trim();
  if (!/^\d{6,20}$/.test(idNota)) return { ok: false, codigo: 'FALHA', nada_enviado: true, erro: 'nota do Bling invalida' };
  const justificativa = cancJustificativa(p.justificativa);
  if (!justificativa) return { ok: false, codigo: 'FALHA', nada_enviado: true, erro: 'a justificativa precisa de 15 a 255 letras' };
  const tab = await ocorrAcharAba();
  if (!tab) return { ok: false, codigo: 'SEM_ABA', nada_enviado: true, erro: 'nenhuma aba do www.bling.com.br aberta (e acordada) neste navegador' };
  let res = null;
  try {
    res = await Promise.race([
      chrome.scripting.executeScript({ target: { tabId: tab.id }, func: cancelarNaPagina, args: [{ urlEnvelope: CANC_ENVELOPE_URL, urlCancelar: CANC_URL, idNota, justificativa, prazoMs: CANC_PRAZO_MS }] }),
      new Promise((ok) => setTimeout(() => ok('PRAZO'), 2 * CANC_PRAZO_MS + 5000)),
    ]);
  } catch (e) { return { ok: false, codigo: 'TALVEZ', erro: 'a aba do Bling nao devolveu o resultado (' + String((e && e.message) || e).slice(0, 120) + ') — pode ter pedido o cancelamento' }; }   /* (Codex #1229: a aba fechada ou recarregada DEPOIS do pedido tambem cai aqui: o checkout confere no Bling) */
  if (res === 'PRAZO') return { ok: false, codigo: 'TALVEZ', erro: 'a aba do Bling nao respondeu a tempo' };
  return cancLerResultado(Array.isArray(res) && res[0] ? res[0].result : null);
}
