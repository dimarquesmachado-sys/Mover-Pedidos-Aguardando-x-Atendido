'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   CLIENTE DA API DO BLING — as três empresas (13/09/2026).

   Passo 2.7. Depois dos portes de hoje (envio nativo, renovação proativa), o que
   sobrava entre as cópias era rótulo de log e nome de env — a Girassol não
   prefixa nada, porque foi a primeira empresa do repositório.

   As pausas entre chamadas continuam POR EMPRESA: elas existem pra não estourar
   a cota do Bling, e a cota é da conta, não do código. Empresa que vende mais
   pode precisar de ritmo diferente da que vende menos.
   ──────────────────────────────────────────────────────────────────────────── */

/* 16/09 (P2 do Codex) — a mensagem do throw abaixo precisa do id de contrato (pro
   SKIP_EMPRESAS) e do slug HTTP real da rota /descobrir-ids desta empresa, e nenhum dos
   dois dá pra derivar do `rotulo` por fórmula (o slug do checkout-offline não segue o
   prefixo de env). As três são as únicas que passam por aqui hoje — a lista some inteira
   nos testes de espelho se um rótulo novo aparecer sem entrada aqui. */
const _EMPRESA_POR_ROTULO = {
  GIRASSOL: { id: 'girassol', slugDescobrirIds: 'girassol-backup-offline' },
  AMB:      { id: 'ambtotal', slugDescobrirIds: 'amb-checkout-offline' },
  GOOD:     { id: 'good',     slugDescobrirIds: 'good-checkout-offline' },
};

function criarBlingApi(cfg) {
  for (const nome of ['rotulo', 'envPausaMs', 'envGetPausaMs', 'envMaxPaginas', 'envMaxPaginasNfe',
                      'envJanelaUltimosDias', 'envMeLojaIds', 'envSituacaoAguardando']) {
    if (!cfg || cfg[nome] == null) throw new Error('lib/fiscal/bling-api: falta ' + nome);
  }
  const { rotulo } = cfg;

  const fetch = require('node-fetch');
  const _porteiro = require('./porteiro-fiscal').criarPorteiroFiscal(rotulo);   // 13/10: vez no porteiro (operacao)

  const BLING_API = 'https://api.bling.com.br/Api/v3';

  // IDs da AMBTotal (745122 AGUARDANDO, 745123 DESPACHADOS, 9 Atendido)
  const SITUACAO_ATENDIDO   = 9;
  const SITUACAO_AGUARDANDO = parseInt(process.env[cfg.envSituacaoAguardando] || '745122');
  /* 16/09 — O ID HERDADO SAIU. Ele decidia quais pedidos o F1 considera do Mercado Livre, e
     o padrão era '206017293' — o canal da AMB. Qualquer empresa sem a env própria julgava os
     pedidos DELA pelo canal de OUTRA, sem erro nenhum aparecer: o F1 simplesmente ignorava
     tudo. Mantive o padrão em 15/09 porque não dava pra ver o Render daqui e removê-lo
     poderia quebrar quem dependesse dele.

     Agora a evidência existe, e veio de produção: a rota /descobrir-ids provou o canal de
     cada empresa contra a própria conta do ML e conferiu contra o Render — as três apareceram
     com a env presente e o valor CERTO (AMB 206017293, Girassol 203146903, GOOD 203296034).
     Ninguém depende do herdado.

     Sem a env, agora falha alto. A alternativa é o silêncio, que é pior: a empresa sobe,
     responde 200 em tudo e não move um pedido — e ninguém liga uma coisa à outra.

     16/09 (P2 do Codex) — a mensagem original mandava rodar "/<empresa>/descobrir-ids", uma
     rota que não existe (o slug real é o do checkout-offline de cada empresa), E que fica
     INALCANÇÁVEL nesse exato cenário: config/empresas.js exige TODAS as lojas ativas de uma
     vez (é o mesmo "falha alto, não vira fantasma" desta nota), então este throw derruba o
     boot do servidor INTEIRO — não só desta empresa —, e sem o servidor de pé nenhuma rota
     HTTP responde. A saída que funciona ANTES do boot é tirar só esta empresa da lista com
     SKIP_EMPRESAS: o resto sobe, a própria rota de descoberta DELA sobe junto (ela não lê
     ME_LOJA_IDS pra existir, só pra o F1 rodar), e dá pra pegar o valor sem editar código. */
  const _lojaIdsBrutos = String(process.env[cfg.envMeLojaIds] || '').trim();

  /* 16/09 — A PROTEÇÃO FICA NO USO, NÃO NO BOOT. O conserto anterior derrubava o boot quando
     a env faltava, e isso tinha dois custos: o CI não passa essas envs (deixando o ai-safety
     vermelho, e corrigir exigiria o dono aplicar mudança de workflow à mão, porque meu token
     não tem escopo `workflow`), e derrubar o servidor inteiro por UMA empresa sem canal leva
     as outras duas junto.
     O que protege de verdade é a função que DECIDE se o pedido é do Mercado Livre: sem canal
     declarado ela não pode responder "não é do ML" pra tudo — esse era exatamente o silêncio
     que o id herdado causava. Ela recusa, e só aquela empresa fica parada, com a causa no log. */
  /* 16/09 (P2 do Codex) — o F3 (nfe-ml-fluxo.js) tem o PRÓPRIO guarda de canal vazio, porque
     lê ME_LOJA_IDS exportado direto em vez de passar por canaisDeclarados(). Sem esta função
     exportada, aquele guarda não tinha como saber a rota real de /descobrir-ids desta empresa
     nem o nome da env — e caiu de volta no molde genérico "/descobrir-ids do checkout-offline",
     que é exatamente o que este comentário já tinha corrigido aqui. Uma função só, os dois
     guardas usam. */
  function mensagemCanalFaltando() {
    /* a rota REAL desta empresa, não o molde "/<empresa>/descobrir-ids" que ninguém consegue
       colar — o slug do checkout não segue o prefixo de env (conserto do Codex nesta rodada). */
    const _emp = _EMPRESA_POR_ROTULO[rotulo];
    return '[' + rotulo + '] falta ' + cfg.envMeLojaIds + ': sem ela o F1 não sabe quais ' +
      'canais de venda são do Mercado Livre e NÃO vai mover pedido nenhum desta empresa. ' +
      (_emp ? 'Rode /' + _emp.slugDescobrirIds + '/descobrir-ids (prova o canal contra a conta do ML) ' +
              'e cole o valor em ' + cfg.envMeLojaIds + ' no Render.'
            /* 16/09 (P2 do Codex): rótulo fora da tabela é empresa MONTADA PELO CONTRATO, que
               não tem pasta de checkout — logo, não tem rota /descobrir-ids própria. Mandá-la
               "rodar o /descobrir-ids desta empresa" é mandar o dono a um 404, e ele ia
               procurar o que não existe em vez de resolver. */
            : 'Esta empresa é montada pelo contrato (sem pasta), então não tem rota ' +
              '/descobrir-ids própria: pegue o id do canal do Mercado Livre direto no Bling dela ' +
              'e cole em ' + cfg.envMeLojaIds + ' no Render.');
  }

  let _avisouSemCanal = false;
  function canaisDeclarados() {
    if (ME_LOJA_IDS.length) return ME_LOJA_IDS;
    if (!_avisouSemCanal) {
      _avisouSemCanal = true;
      console.error(mensagemCanalFaltando());
    }
    return null;
  }
  /* 16/09 (P2 do Codex) — DESCARTAR O ITEM INVÁLIDO EM SILÊNCIO É PIOR QUE RECUSAR TUDO.
     `203296034,abc` virava uma lista "válida" com um id só: o F1 seguia normalmente e
     ignorava todos os pedidos do canal que foi digitado errado — sem erro, sem aviso, e com
     o dono achando que configurou os dois. Um item ruim invalida a lista inteira. */
  const _itens = _lojaIdsBrutos.split(',').map(x => String(x).trim()).filter(Boolean);
  const _invalidos = _itens.filter(x => !/^\d+$/.test(x));
  const ME_LOJA_IDS = _invalidos.length ? [] : _itens.map(Number);
  if (_invalidos.length) {
    console.error('[' + rotulo + '] ' + cfg.envMeLojaIds + ' tem item inválido: ' +
      _invalidos.map(x => '"' + x.slice(0, 20) + '"').join(', ') +
      ' — a lista inteira foi RECUSADA. Aceitar os válidos e descartar o resto faria esta empresa ' +
      'ignorar os pedidos do canal digitado errado, em silêncio.');
  }
  /* 16/09 — este throw também saiu do boot, pelo mesmo motivo do outro: env vazia ou com lixo
     não pode derrubar as TRÊS empresas. Sem id válido, ME_LOJA_IDS fica vazio e o guarda
     canaisDeclarados() abaixo recusa a decisão do F1 com a causa no log — só esta empresa
     para. Foi exatamente isto que o boot do CI, sem env nenhuma, pegou. */
  if (ME_LOJA_IDS.length) console.log('[' + rotulo + ' blingApi] canais do ML: ' + ME_LOJA_IDS.join(', ') + ' (de ' + cfg.envMeLojaIds + ')');
  const JANELA_DIAS = parseInt(process.env[cfg.envJanelaUltimosDias] || '15');
  const MAX_PAGINAS = parseInt(process.env[cfg.envMaxPaginas] || '5');
  const MAX_PAGINAS_NFE = parseInt(process.env[cfg.envMaxPaginasNfe] || '8');
  const PAUSA_MS    = parseInt(process.env[cfg.envPausaMs] || '700');
  const GET_PAUSA_MS = parseInt(process.env[cfg.envGetPausaMs] || '500');

  let _ultimaReq = 0;
  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
  async function esperarSlot(minMs) {
  const agora = Date.now();
  const espera = Math.max(0, _ultimaReq + minMs - agora);
  if (espera > 0) await sleep(espera);
  _ultimaReq = Date.now();
  }

  function getPeriodo() {
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const fim = new Date(hoje);
  const ini = new Date(hoje);
  ini.setDate(ini.getDate() - (JANELA_DIAS - 1));
  const fmt = d => d.toISOString().split('T')[0];
  return { inicial: fmt(ini), final: fmt(fim) };
  }

  /* só LEITURA: repetir às cegas não muda nada no Bling. A escrita (mudar a situação) tem a regra dela em alterarSituacao */
  async function fetchComRetry(url, options, ctx, tentativas = 6) {
  let ultimoErro = null;
  for (let t = 1; t <= tentativas; t++) {
    await esperarSlot(GET_PAUSA_MS);
    const _ficha = await _porteiro.vez();   // 13/10: a conta e uma so pras 3 frentes — pede a vez
    let resp;
    /* 15/12 (Codex A076): PRAZO nas leituras (GET) — lista, detalhe do pedido e da NF. Sem ele uma conexão que nunca
       responde prendia a rodada (F1/F2/F3) e a trava pulava as seguintes até o deploy. node-fetch 2: `timeout` cobre a
       conexão E o corpo (o resp.json() de quem chama). Estourou = erro de rede, tenta de novo como os outros. BLING_GET_TIMEOUT_MS ajusta (padrão 30 s). */
    const _opt = (!options.method || String(options.method).toUpperCase() === 'GET') && options.timeout == null && !options.signal
      ? Object.assign({}, options, { timeout: Number(process.env.BLING_GET_TIMEOUT_MS || 30000) }) : options;
    try {
      resp = await fetch(url, _opt);
    } catch (e) {
      ultimoErro = e;
      console.error(`[${rotulo} blingApi] Erro de rede em ${ctx} (tentativa ${t}/${tentativas}):`, e.message);
      if (t === tentativas) throw new Error(`API Bling ${rotulo} (${ctx}) erro de rede: ${e.message}`);
      await sleep(1000 * t);
      continue;
    }
    if (resp.status >= 200 && resp.status < 300) { _porteiro.ok(_ficha); return resp; }
    if (resp.status === 401) throw Object.assign(new Error('TOKEN_EXPIRADO'), { code: 401 });
    if (resp.status === 429) {
      _porteiro.aviso429(_ficha, resp);
      console.warn(`[${rotulo} blingApi] HTTP 429 em ${ctx} (tentativa ${t}/${tentativas}) — aguardando`);
      if (t === tentativas) throw new Error(`API Bling ${rotulo} (${ctx}) HTTP 429 após ${tentativas} tentativas`);
      await sleep(2000 * t);
      continue;
    }
    const txt = await resp.text();
    console.error(`[${rotulo} blingApi] HTTP ${resp.status} em ${ctx}:`, txt.slice(0, 300));
    if (t === tentativas) throw new Error(`API Bling ${rotulo} (${ctx}) HTTP ${resp.status}`);
    await sleep(1000 * t);
  }
  throw new Error(`API Bling ${rotulo} (${ctx}) falhou após ${tentativas} tentativas${ultimoErro ? ': ' + ultimoErro.message : ''}`);
  }

  async function getPedidoDetalhe(token, idPedido) {
  const url = `${BLING_API}/pedidos/vendas/${idPedido}`;
  const resp = await fetchComRetry(
    url,
    { headers: { Authorization: `Bearer ${token}` } },
    `detalhe pedido=${idPedido}`
  );
  const data = await resp.json();
  return data.data || null;
  }

  /**
   * Busca pedidos por situação.
   * API Bling v3 ignora o filtro de situação — fazemos filtro LOCAL.
   */
  /* ═══ 22/12/2026 (auditoria do Codex de 12/2026, A057): "O teto de páginas corta pedidos antes do rodízio". Só chegavam aos
     fluxos as primeiras MAX_PAGINAS páginas (500 pedidos brutos; 800 notas no F3): o que estivesse depois NUNCA era visto — o
     rodízio do F1/F2/F3 gira dentro do que recebeu — e a lista voltava sem dizer que foi cortada.
     O teto por rodada FICA (a cota do Bling é da conta: nada de subir o teto no expediente). O que muda:
     · a lista é lida por FAIXAS de páginas (do tamanho do teto). A faixa que parou no teto tem continuação; a lista devolvida
       leva a `cobertura` ({ de, ate, completa, continua_em }) — `completa` = começou na página 1 E chegou ao fim — e o log
       avisa quando a rodada viu só um pedaço;
     · QUEM ANDA A FAIXA É O FLUXO (Codex #1460): a faixa só passa pra seguinte depois que o fluxo deu a vez a TODOS os pedidos
       dela — `lista.cobertura.rodadaFeita(idsAvaliados, idsDaFila)`, no FIM de cada rodada que terminou (a rodada que estoura
       no meio — token vencido, trava superada — não avisa, e a mesma faixa volta). A peça guarda QUEM já teve a vez nesta
       faixa (os ids, não uma conta de quantos): fecha quando não sobra ninguém da fila sem ter tido a vez. Andar a página
       sozinha a cada rodada fazia o rodízio do F1/F2 cair sempre nos mesmos pedaços de cada faixa; contar "lote por rodada"
       errava no F3, que não gira (pega sempre as mais novas e as mais antigas). A última faixa fechada volta pra página 1.
       Sem `rodadaFeita`, a faixa não anda. Válvula: se o fluxo nunca chega em alguém (rodadas demais pra fila que tem), a
       faixa anda assim mesmo, com aviso no log — o resto da lista não pode ficar sem ser visto por causa de um pedido.
     A marca é por instância (por empresa), por lista, e vale só pra MESMA janela de datas (virou o dia, recomeça da 1). ═══ */
  const _ondeParou = new Map();   // chave da lista → { janela, de, vistos:Set, rodadas, maiorFila, maiorLote }
  const _novaMarca = (janela, de) => ({ janela, de, vistos: new Set(), rodadas: 0, maiorFila: 0, maiorLote: 0 });
  function _paginaInicial(chave, janela) { const m = _ondeParou.get(chave); return (m && m.janela === janela && m.de > 1) ? m.de : 1; }
  function _fecharCobertura(todos, chave, janela, de, ate, chegouAoFim) {
    let m = _ondeParou.get(chave);
    if (!m || m.janela !== janela || m.de !== de) { m = _novaMarca(janela, de); _ondeParou.set(chave, m); }
    const completa = de === 1 && chegouAoFim;
    const cobertura = { de, ate, completa, continua_em: chegouAoFim ? null : ate + 1 };
    Object.defineProperty(cobertura, 'rodadaFeita', { enumerable: false, value: (idsAvaliados, idsDaFila) => {
      if (completa || _ondeParou.get(chave) !== m) return false;          /* a lista inteira numa faixa só (nada a andar), ou cobertura de faixa que já passou */
      const lote = Array.isArray(idsAvaliados) ? idsAvaliados : [], fila = Array.isArray(idsDaFila) ? idsDaFila : [];
      for (const id of lote) m.vistos.add(String(id));
      m.rodadas++; m.maiorFila = Math.max(m.maiorFila, fila.length); m.maiorLote = Math.max(m.maiorLote, lote.length);
      const semVez = fila.filter((id) => !m.vistos.has(String(id))).length;
      if (semVez > 0) {
        const valvula = 3 * Math.ceil(m.maiorFila / Math.max(1, m.maiorLote)) + 10;
        if (m.rodadas < valvula) return false;                            /* ainda tem gente desta faixa sem ter tido a vez */
        console.warn(`[${rotulo} blingApi] ⚠️ lista ${chave}: a faixa das páginas ${de} a ${ate} andou depois de ${m.rodadas} rodadas com ${semVez} da fila ainda sem vez — pra o resto da lista não ficar sem ser visto`);
      }
      _ondeParou.set(chave, _novaMarca(janela, chegouAoFim ? 1 : ate + 1));
      return true;
    } });
    Object.defineProperty(todos, 'cobertura', { value: cobertura, enumerable: false });
    return cobertura;
  }

  async function getPedidosPorStatus(token, statusId, dataInicial, dataFinal) {
  const todos = [];
  let totalBruto = 0;
  const _chave = 'pedidos:' + statusId, _janela = dataInicial + '|' + dataFinal;
  const _de = _paginaInicial(_chave, _janela);
  let _ate = _de, _fim = false;
  for (let pag = _de; pag < _de + MAX_PAGINAS; pag++) {
    _ate = pag;
    const url =
      // 🐛 28/07 — os parâmetros CERTOS da API v3 do Bling para PEDIDOS são dataInicial/dataFinal.
      // Com "dataEmissaoInicial/Final" (que não existem aqui) o Bling IGNORAVA o filtro e devolvia
      // TODOS os pedidos naquela situação, de todos os tempos. Como o F1 processa só os primeiros
      // MAX_F1 da lista, ele mastigava os mais ANTIGOS e nunca chegava nos pedidos do dia.
      // (O endpoint /nfe mais abaixo usa dataEmissaoInicial de verdade — aquele está certo.)
      `${BLING_API}/pedidos/vendas?idsSituacoes=${statusId}` +
      `&dataInicial=${dataInicial}&dataFinal=${dataFinal}` +
      `&limite=100&pagina=${pag}`;
    const resp = await fetchComRetry(
      url,
      { headers: { Authorization: `Bearer ${token}` } },
      `lista status=${statusId} pag=${pag}`
    );
    const data = await resp.json();
    const bruto = data.data || [];
    totalBruto += bruto.length;
    const lista = bruto.filter(p => p.situacao?.id === statusId);
    console.log(`[${rotulo} blingApi] Status ${statusId} pag=${pag} → API=${bruto.length} filtrado=${lista.length}`);
    todos.push(...lista);
    if (bruto.length < 100) { _fim = true; break; }
  }
  if (totalBruto !== todos.length) {
    console.log(`[${rotulo} blingApi] Filtro local protegeu: API trouxe ${totalBruto}, válidos=${todos.length}`);
  }
  const _cob = _fecharCobertura(todos, _chave, _janela, _de, _ate, _fim);
  if (!_cob.completa) {
    console.warn(`[${rotulo} blingApi] ⚠️ lista status=${statusId}: cobertura PARCIAL nesta rodada (páginas ${_de} a ${_ate}, ${todos.length} válidos de ${totalBruto})` +
      (_cob.continua_em ? ` — parou no teto de ${MAX_PAGINAS} páginas; quando o fluxo der a vez a todos desta faixa, continua na página ${_cob.continua_em}` : ' — chegou ao fim; depois desta faixa, recomeça da página 1'));
  }
  return todos;
  }

  function getCodigoRastreio(p) {
  const v = p?.transporte?.volumes?.[0];
  const codigo =
    v?.codigoRastreamento ||
    v?.codigoRastreio ||
    v?.tracking ||
    v?.codigo ||
    p?.transporte?.codigoRastreamento ||
    '';
  return String(codigo).trim();
  }

  function isMercadoEnviosPorLoja(p) {
  if (!p) return false;
  const canais = canaisDeclarados();
  /* sem canal declarado NÃO responde "não é do ML": isso faria o F1 ignorar tudo em silêncio,
     que é o bug que o id herdado causava. */
  if (!canais) throw new Error('[' + rotulo + '] ' + cfg.envMeLojaIds + ' não declarada — não dá pra dizer se o pedido é do Mercado Livre');
  return canais.includes(p.loja?.id);
  }

  /* 25/12/2026 (auditoria do Codex A054) — MUDAR A SITUAÇÃO SEM REPETIR ÀS CEGAS. Eram até seis PATCHs seguidos: se o primeiro
     pegasse e a resposta se perdesse, o seguinte ia por cima do que tivesse mudado no meio (o pedido cancelado ou despachado voltava
     pro ATENDIDO). Agora, antes de repetir, relê o pedido:
       · já está onde a gente queria: feito, não repete;
       · saiu de onde estava (`situacaoOrigem`), ou não deu pra ler: PARA — a próxima rodada decide com o pedido de verdade;
       · continua onde estava: aí sim, pede de novo.
     Recusa do Bling (4xx) não se repete. Com prazo (BLING_PATCH_TIMEOUT_MS, 30 s): sem resposta é dúvida, e dúvida se resolve lendo. */
  async function alterarSituacao(token, idPedido, novaSituacao, situacaoOrigem) {
  const url = `${BLING_API}/pedidos/vendas/${idPedido}/situacoes/${novaSituacao}`;
  const ctx = `PATCH pedido=${idPedido} → ${novaSituacao}`, MAX = 6;
  for (let t = 1; t <= MAX; t++) {
    await esperarSlot(PAUSA_MS);
    const _ficha = await _porteiro.vez();
    let resp = null, falha = null;
    try { resp = await fetch(url, { method: 'PATCH', headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, timeout: Number(process.env.BLING_PATCH_TIMEOUT_MS || 30000) }); }
    catch (e) { falha = 'erro de rede: ' + String((e && e.message) || e); }
    if (resp) {
      if (resp.status >= 200 && resp.status < 300) {
        _porteiro.ok(_ficha);
        console.log(`[${rotulo} blingApi] Pedido ${idPedido} → situação ${novaSituacao} ✓`);
        return;
      }
      if (resp.status === 401) throw Object.assign(new Error('TOKEN_EXPIRADO'), { code: 401 });
      falha = 'HTTP ' + resp.status;
      if (resp.status === 429) _porteiro.aviso429(_ficha, resp);
      else {
        const txt = await resp.text().catch(() => '');
        console.error(`[${rotulo} blingApi] HTTP ${resp.status} em ${ctx}:`, String(txt).slice(0, 300));
        if (resp.status < 500 && resp.status !== 408) throw new Error(`API Bling ${rotulo} (${ctx}) ${falha}`);
      }
    }
    console.warn(`[${rotulo} blingApi] ${falha} em ${ctx} (tentativa ${t}/${MAX}) — releio o pedido antes de decidir`);
    await sleep((resp && resp.status === 429 ? 2000 : 1000) * t);
    let agora = null;
    try { const p = await getPedidoDetalhe(token, idPedido); agora = p && p.situacao && p.situacao.id != null ? Number(p.situacao.id) : null; }
    catch (e) {
      if (e && (e.code === 401 || e.message === 'TOKEN_EXPIRADO')) throw e;
      throw new Error(`API Bling ${rotulo} (${ctx}) ${falha}; e não consegui reler o pedido — não repito`);
    }
    if (agora === Number(novaSituacao)) { console.log(`[${rotulo} blingApi] Pedido ${idPedido} já está na situação ${novaSituacao} — a mudança pegou, a resposta é que se perdeu`); return; }
    if (agora === null || agora !== Number(situacaoOrigem)) throw new Error(`API Bling ${rotulo} (${ctx}) ${falha}; o pedido está na situação ${agora === null ? 'desconhecida' : agora} — não repito`);
    if (t === MAX) throw new Error(`API Bling ${rotulo} (${ctx}) ${falha} após ${MAX} tentativas`);
  }
  }

  // ─── F3: NF-e ────────────────────────────────────────────────────────────────
  /* 17/10 — GERAR A NF-e DO PEDIDO (POST /pedidos/vendas/{id}/gerar-nfe — o mesmo endpoint do módulo das lixas).
     A nota nasce PENDENTE; quem transmite é o Corrigir-NFs (com as travas de Full e de prazo de disponibilidade) e quem
     manda pro ML é o F3. POST NÃO é repetido em erro de rede: a nota pode ter sido criada mesmo sem resposta — quem chama
     confere o pedido de novo (notaFiscal) antes de tentar outra vez. */
  async function gerarNFeDoPedido(token, idPedido) {
    await esperarSlot(PAUSA_MS);
    const _ficha = await _porteiro.vez();
    let resp;
    /* Codex #712: com prazo — sem ele, uma conexão que nunca responde prende o F2 (o guarda de "rodando") até reiniciar.
       Estourou o prazo = AMBÍGUO (a nota pode ter sido criada): não repete na hora, o próximo ciclo confere o pedido */
    const _ac = new AbortController();
    const _tm = setTimeout(() => _ac.abort(), Number(process.env.GERAR_NFE_TIMEOUT_MS || 30000));
    try {
      resp = await fetch(`${BLING_API}/pedidos/vendas/${idPedido}/gerar-nfe`,
        { method: 'POST', headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', 'Content-Type': 'application/json' }, body: '{}', signal: _ac.signal });
    } catch (e) { clearTimeout(_tm); return { ok: false, ambiguo: true, erro: (_ac.signal.aborted ? 'sem resposta no prazo' : 'rede: ' + String(e.message || e)).slice(0, 120) }; }
    if (resp.status === 401) { clearTimeout(_tm); throw Object.assign(new Error('TOKEN_EXPIRADO'), { code: 401 }); }
    if (resp.status === 429) { clearTimeout(_tm); _porteiro.aviso429(_ficha, resp); return { ok: false, erro: 'HTTP 429' }; }
    /* 05/11 (auditoria do Codex no SHA 208fdb7d, achado F07): o prazo era desarmado assim que chegavam os CABEÇALHOS e o
       corpo era lido sem prazo -- um Bling que manda o cabeçalho e não termina o corpo prendia o F2 (o guarda de
       "rodando") até reiniciar o servidor, que é exatamente o que o prazo do #712 existe pra evitar. Agora o corpo
       também é lido DENTRO do prazo; se não chega: 2xx = a nota foi criada (segue sem o id, como antes); 5xx ou resposta
       incompleta sem status conclusivo = AMBÍGUO (o próximo ciclo confere o pedido); 4xx = erro. */
    let txt = '';
    try { txt = await resp.text(); }
    catch (e) {
      clearTimeout(_tm);
      const _m = (_ac.signal.aborted ? 'resposta incompleta no prazo' : 'rede ao ler a resposta: ' + String(e.message || e)).slice(0, 120);
      if (resp.status >= 200 && resp.status < 300) { _porteiro.ok(_ficha); console.log(`[${rotulo} blingApi] NF-e gerada do pedido ${idPedido} (HTTP ${resp.status}; ${_m} -- sem o id da NF)`); return { ok: true, nfId: null }; }
      if (resp.status >= 400 && resp.status < 500) return { ok: false, status: resp.status, erro: 'HTTP ' + resp.status + ' (' + _m + ')' };
      return { ok: false, ambiguo: true, status: resp.status, erro: 'HTTP ' + resp.status + ' (' + _m + ' -- ambíguo, a nota pode ter sido criada)' };
    }
    clearTimeout(_tm);
    /* acerto do #712: erro de SERVIDOR (5xx) também é ambíguo — o Bling pode ter criado a nota e falhado depois. Trava de
       6 h como no erro de rede; o ciclo seguinte relê o pedido (notaFiscal) antes de qualquer nova tentativa */
    if (resp.status >= 500) return { ok: false, ambiguo: true, status: resp.status, erro: 'HTTP ' + resp.status + ' (ambíguo — a nota pode ter sido criada): ' + String(txt).slice(0, 160) };
    if (resp.status < 200 || resp.status >= 300) return { ok: false, status: resp.status, erro: 'HTTP ' + resp.status + ': ' + String(txt).slice(0, 200) };
    _porteiro.ok(_ficha);
    let j = null; try { j = JSON.parse(txt); } catch (e) {}
    const nfId = (j && j.data && (j.data.id || (j.data.data && j.data.data.id))) || (j && j.id) || null;   // o Bling devolve pouco (lixas)
    console.log(`[${rotulo} blingApi] NF-e gerada do pedido ${idPedido}${nfId ? ' (NF ' + nfId + ')' : ''}`);
    return { ok: true, nfId };
  }

  async function getNFesAutorizadas(token, dataInicial, dataFinal) {
  const todos = [];
  let truncado = true;
  /* (22/12, A057) a mesma continuação da lista de pedidos: a rodada que para no teto continua, na seguinte, de onde parou */
  const _chave = 'nfe:5', _janela = dataInicial + '|' + dataFinal;
  const _de = _paginaInicial(_chave, _janela);
  let _ate = _de;
  for (let pag = _de; pag < _de + MAX_PAGINAS_NFE; pag++) {
    _ate = pag;
    const url =
      `${BLING_API}/nfe?situacao=5` +
      `&dataEmissaoInicial=${dataInicial}&dataEmissaoFinal=${dataFinal}` +
      `&limite=100&pagina=${pag}`;
    const resp = await fetchComRetry(
      url,
      { headers: { Authorization: `Bearer ${token}` } },
      `lista NFs pag=${pag}`
    );
    const data = await resp.json();
    const lista = data.data || [];
    console.log(`[${rotulo} blingApi] NFs autorizadas pag=${pag} → ${lista.length}`);
    todos.push(...lista);
    if (lista.length < 100) { truncado = false; break; }
  }
  const _cob = _fecharCobertura(todos, _chave, _janela, _de, _ate, !truncado);
  if (!_cob.completa) {
    console.warn(`[${rotulo} blingApi] ⚠️ NFs autorizadas: cobertura PARCIAL nesta rodada (páginas ${_de} a ${_ate}, ${todos.length} NFs)` +
      (_cob.continua_em ? ` — parou no teto de ${MAX_PAGINAS_NFE} páginas; quando o F3 der a vez a todas desta faixa, continua na página ${_cob.continua_em}` : ' — chegou ao fim; depois desta faixa, recomeça da página 1'));
  }
  return todos;
  }

  async function getNFeDetalhe(token, nfeId) {
  const url = `${BLING_API}/nfe/${nfeId}`;
  const resp = await fetchComRetry(
    url,
    { headers: { Authorization: `Bearer ${token}` } },
    `detalhe NF=${nfeId}`
  );
  const data = await resp.json();
  return data.data || null;
  }

  /* 13/09 — PORTE DA GIRASSOL (decisão do dono: "uma tem, agora ambas têm"). Envio NATIVO
   Bling → marketplace: o Bling é integrador oficial do ML e faz o handshake fiscal que o
   push cru de XML não faz. A Girassol usa isso como 1ª tentativa no reenvio MANUAL — que é
   justamente quando o automático já falhou —, e aqui não existia: a AMB/GOOD só repetiam o
   mesmo push que não tinha funcionado. */
  async function enviarNFeParaLojaVirtual(token, nfeId) {
  const url = `${BLING_API}/nfe/${nfeId}/enviar-loja-virtual`;
  await esperarSlot(PAUSA_MS);
  const resp = await _porteiro.chamar(() => fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' }
  }));
  const data = await resp.json().catch(() => ({}));
  console.log(`[${rotulo} blingApi] NF ${nfeId} → enviar-loja-virtual HTTP ${resp.status} ${JSON.stringify(data).slice(0, 400)}`);
  if (resp.status === 401) throw Object.assign(new Error('TOKEN_EXPIRADO'), { code: 401 });
  if (!(resp.status >= 200 && resp.status < 300)) {
    throw new Error(`Bling enviar-loja-virtual NF=${nfeId} HTTP ${resp.status}: ${JSON.stringify(data).slice(0, 400)}`);
  }
  return { httpStatus: resp.status, data };
  }

  // ─── Memória do dia ──────────────────────────────────────────────────
  const _mem = new Map();
  /* 23/12/2026 (Codex A091): o dia da memória é o de São Paulo — em UTC a chave mudava às 21h e a limpeza da virada
     (meia-noite de Brasília) chegava três horas atrasada. NÃO é a janela da consulta ao Bling (getPeriodo). */
  const hojeStr = require('./tentativas-do-dia').hojeSP;
  const chave = (f, id) => `${f}:${hojeStr()}:${id}`;
  const jaProcessado = (f, id) => _mem.get(chave(f, id)) === true;
  const marcarProcessado = (f, id) => _mem.set(chave(f, id), true);
  function limparMemoriaAntiga() {
  const hoje = hojeStr();
  let n = 0;
  for (const k of _mem.keys()) {
    if (!k.includes(`:${hoje}:`)) { _mem.delete(k); n++; }
  }
  console.log(`[${rotulo} blingApi] Memória antiga limpa (${n} entradas)`);
  }

  return {
    gerarNFeDoPedido,
  enviarNFeParaLojaVirtual,
  SITUACAO_ATENDIDO, SITUACAO_AGUARDANDO, ME_LOJA_IDS,
  getPeriodo, sleep,
  getPedidosPorStatus, getPedidoDetalhe,
  isMercadoEnviosPorLoja,
  mensagemCanalFaltando,
  getCodigoRastreio,
  alterarSituacao,
  jaProcessado, marcarProcessado, limparMemoriaAntiga,
  getNFesAutorizadas, getNFeDetalhe
  };

}

module.exports = { criarBlingApi };
