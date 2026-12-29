'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   ROTAS DE SEPARAÇÃO E LOCALIZAÇÃO — segunda fatia do passo 4 (15/09/2026).

   Seis rotas, corpo idêntico nas três empresas, e coesas de verdade: localização
   física do produto, log de quem mudou o quê, montagem da separação e o par
   reservar/liberar que o estoquista usa para não dois pegarem o mesmo pedido.

   ⚠️ COMO A PRIMEIRA FATIA ENSINOU: este handler NÃO valida sessão. Quem o
   registra PRECISA fazê-lo DEPOIS do portão de sessão do módulo — no #480 a
   delegação foi parar no topo do handle e duas rotas passaram a responder sem
   autenticação, porque o corpo idêntico não garantia o mesmo contexto antes dela.
   Conferido para estas seis, nas três empresas, que todas ficam depois do portão.
   `scripts/teste-rotas-separacao.js` trava a posição.

   O que entra por parâmetro: a TAG do log (GIRABKP, AMBBKP, GOODBKP) — Codex #482
   apontou que o log de /salvar-localizacao vinha com [AMBBKP] fixo no corpo
   compartilhado, atribuindo mudanças de localização da Girassol e da GOOD à AMB.
   ──────────────────────────────────────────────────────────────────────────── */

const { escolher, POR_BUSCA } = require('./cadastro-do-sku');

function criar(cfg) {
  for (const n of ['prefixo', 'tag', 'json', 'readBody', 'readJson', 'writeJson', 'blingGet', 'blingWrite',
                   'lerReservas', 'locCache', 'localizacaoDeProduto', 'salvarLoc',
                   'montarSeparacao', 'montarSeparacaoPorPedido', 'RESERVAS_FILE', 'LOC_LOG_FILE']) {
    if (!cfg || cfg[n] == null) throw new Error('lib/checkout/rotas-separacao: falta ' + n);
  }
  const { prefixo, tag, json, readBody, readJson, writeJson, blingGet, blingWrite, lerReservas,
          locCache, localizacaoDeProduto, salvarLoc, montarSeparacao, montarSeparacaoPorPedido,
          RESERVAS_FILE, LOC_LOG_FILE } = cfg;

  /* 30/11 — a GRAVAÇÃO separada da rota (Codex #1020): a 📍 Localização (rotas-galpao-local) sobe a lista de endereços
     do produto por aqui, do SERVIDOR e em fila, lendo o estado mais novo — o navegador não manda mais a lista dele.
     → { ok, sku, localizacao, de } | { ok:false, erro } (o mesmo corpo que a rota sempre respondeu)
     `signal` (opcional): o prazo de quem chama cancela a consulta e a gravação (a fila da Localização não pode ficar
     presa num Bling que não responde — Codex #1020). A rota não passa: segue como sempre foi. */
  async function gravarLocalizacao(sku, localizacao, op, signal) {
    /* 04/10 — TODA FALHA PASSA A DEIXAR RASTRO. Até hoje só o SUCESSO era registrado, e a
       falha sumia: o estoquista do galpão não manda print, então quando o pedido trava (foi o
       caso dos pedidos 123037 e 123048 da Girassol) não sobra NADA pra saber o porquê —
       nem depois. Cada motivo pede ação diferente, e sem registro a gente só adivinha. */
    /* Codex #594: `blingGet` devolve status 429 também quando a REDE caiu (`rede: true`,
       `limite: false`) — dizer "HTTP 429" mandaria o dono atrás de cota em vez da rede. */
    const _statusBling = (r) => r.rede && !r.limite ? 'rede fora do ar, o Bling nem respondeu'
      : r.rede && r.limite ? 'limite do Bling (HTTP 429), com queda de rede no meio'
      : 'HTTP ' + r.status;
    const _falhou = (motivo) => console.warn(`[${tag}] localização NÃO salva — SKU ${sku || '(vazio)'} por ${op || '?'}: ${motivo}`);

    if (!sku || sku === '(sem SKU)') { _falhou('SKU inválido'); return { ok: false, erro: 'SKU inválido' }; }
    /* Codex #594: `blingGet` pode REJEITAR (ex.: conexão cai depois dos headers, no
       `r.text()`); sem o catch a rota desenrolava antes de qualquer `_falhou` e o log do
       servidor perdia empresa, SKU e operador. */
    let busca;
    try { busca = await (signal ? blingGet(`/produtos?codigo=${encodeURIComponent(sku)}&limite=${POR_BUSCA}`, 3, signal) : blingGet(`/produtos?codigo=${encodeURIComponent(sku)}&limite=${POR_BUSCA}`)); }
    catch (e) {
      _falhou('consulta ao Bling lançou exceção: ' + (e && e.message || e));
      return { ok: false, erro: 'não consegui consultar o Bling agora — isto NÃO quer dizer que o SKU ' +
        sku + ' não existe; tente de novo em instantes' };
    }
    /* 16/09 — ACHADO DO REPO DE DEVOLUÇÕES: lá, "não encontrado" e "não consigo enxergar"
       chegavam iguais na tela, e o dono concluiu que um pedido não existia quando ele estava
       no Bling. Aqui era o mesmo: `busca.ok` falso caía no mesmo "produto não encontrado".
       São coisas diferentes e mandam fazer coisas diferentes — uma é cadastrar o produto, a
       outra é esperar e tentar de novo. */
    if (!busca.ok) {
      _falhou('Bling: ' + _statusBling(busca) + ' na consulta');
      return { ok: false, erro: 'não consegui consultar o Bling agora (' + _statusBling(busca) +
        ') — isto NÃO quer dizer que o SKU ' + sku + ' não existe; tente de novo em instantes' };
    }
    /* Codex #484 (P2): 2xx com corpo ilegível (JSON quebrado, formato inesperado) deixa
       `ok: true` e `data` null no blingGet — e eu declarava o SKU inexistente com a
       autoridade de quem leu a resposta. É o mesmo erro do commit anterior, um passo mais
       fundo: não basta a resposta ter CHEGADO, ela precisa ter sido ENTENDIDA. */
    if (!busca.data || !Array.isArray(busca.data.data)) {
      _falhou('resposta do Bling ilegível na consulta');
      return { ok: false, erro: 'o Bling respondeu de um jeito que não consegui ler — ' +
        'isto NÃO quer dizer que o SKU ' + sku + ' não existe; tente de novo em instantes' };
    }
    /* 29/12 — GRAVA SÓ NO PRODUTO COM ESTE CÓDIGO. Aqui valia o 1º da lista (`limite=1`): com o filtro do Bling trazendo outro
       produto, ou o cadastro EXCLUÍDO do mesmo código, a localização ia pro produto errado e a tela dizia "salvo"
       (lib/checkout/cadastro-do-sku). Sem certeza, não grava e diz por quê */
    const { produto: item, motivo: semCerteza } = escolher(busca.data.data, sku);
    if (!item && semCerteza) {
      _falhou(semCerteza);
      return { ok: false, erro: 'nada foi gravado: ' + semCerteza + ' (SKU ' + sku + '). Confira o produto no Bling e tente de novo' };
    }
    if (!item) { _falhou('produto não encontrado no Bling'); return { ok: false, erro: 'produto não encontrado p/ SKU ' + sku + ' (o Bling respondeu uma lista vazia — não há produto com esse código)' }; }
    let patch;
    try { patch = await (signal ? blingWrite('PATCH', `/produtos/${item.id}`, { estoque: { localizacao } }, { signal }) : blingWrite('PATCH', `/produtos/${item.id}`, { estoque: { localizacao } })); }
    catch (e) {
      _falhou('gravação no Bling lançou exceção: ' + (e && e.message || e));
      return { ok: false, erro: 'não consegui gravar no Bling agora; tente de novo em instantes' };
    }
    if (!patch.ok) {
      /* Codex #594: o MOTIVO dado pelo Bling (description/type) é o que distingue dois 422;
         só o status não basta pro dono depois que a tela do estoquista some. */
      const _det = patch.data && patch.data.error && (patch.data.error.description || patch.data.error.type);
      _falhou('o Bling recusou a gravação (' + _statusBling(patch) + ')' + (_det ? ': ' + _det : ''));
      return { ok: false, erro: _det || ('erro Bling ' + patch.status) };
    }
    const locC = locCache();
    const locAntiga = locC[sku] || localizacaoDeProduto(item) || '';
    locC[sku] = localizacao; salvarLoc(locC);
    const log = readJson(LOC_LOG_FILE, []);
    log.push({ op: op || '?', sku, de: locAntiga, para: localizacao, em: new Date().toISOString() });
    if (log.length > 3000) log.splice(0, log.length - 3000);    // mantém os últimos 3000
    writeJson(LOC_LOG_FILE, log);
    console.log(`[${tag}] localização ${sku}: "${locAntiga}" → "${localizacao}" por ${op || '?'}`);
    /* 02/12 — a relação das localizações do Bling (a planilha) acompanha o que acabou de ser gravado. Falhar aqui não
       desfaz nada: o Bling já gravou e o log acima já registrou */
    try { _relacao().anotar(sku, localizacao); } catch (e) { console.warn(`[${tag}] relação das localizações não atualizada (${sku}): ` + (e && e.message || e)); }
    return { ok: true, sku, localizacao, de: locAntiga };
  }

  /* 02/12 — A RELAÇÃO DAS LOCALIZAÇÕES DO BLING (lib/checkout/localizacoes-bling): a foto que a indexação profunda do
     catálogo guarda na pasta de cache da empresa (ao lado do log). Aberta na 1ª vez que alguém pede */
  let _rel = null;
  const _relacao = () => _rel || (_rel = (() => { const L = require('./localizacoes-bling'); return L.criar({ arquivo: L.arquivoAoLadoDe(LOC_LOG_FILE), readJson, writeJson }); })());

  /* a relação é do DONO (o catálogo inteiro numa planilha): só admin de verdade — a chave de admin, ou o nome da SESSÃO
     (req._op, posto pelo portão) na lista de admins configurada. `handle.souAdmin(nome)` é a regra da casa pro galpão
     (lista vazia = ninguém), que quem monta a peça liga depois de criá-la (rotas-operacao); sem ela ligada, ninguém passa */
  const _adminDaRelacao = (req) => !!req && (req._admKey === true || (typeof handle.souAdmin === 'function' && !!req._op && handle.souAdmin(String(req._op)) === true));

  const handle = async function handle(req, res, urlObj, method) {
    const p = urlObj.pathname;

    /* GET <prefixo>/localizacoes-bling          → { ok, tem, feito_em, total, com_local, sem_local, locais, sem_detalhe }
       GET <prefixo>/localizacoes-bling.csv?por= → a planilha: por=local (cada localização e os produtos dela — o padrão)
                                                   ou por=produto (produto a produto). Sem foto ainda: 404 com o motivo.
       Só admin (403 pros demais). Só LEEM o arquivo: nenhuma chamada ao Bling */
    if (method === 'GET' && (p === (prefixo + '/localizacoes-bling') || p === (prefixo + '/localizacoes-bling.csv')) && !_adminDaRelacao(req)) {
      json(res, 403, { ok: false, precisa_admin: true, erro: 'só admin vê a relação das localizações' });
      return true;
    }
    if (method === 'GET' && p === (prefixo + '/localizacoes-bling')) {
      json(res, 200, Object.assign({ ok: true }, _relacao().resumo()));
      return true;
    }
    if (method === 'GET' && p === (prefixo + '/localizacoes-bling.csv')) {
      const por = urlObj.searchParams.get('por') === 'produto' ? 'produto' : 'local';
      const r = _relacao().resumo();
      if (!r.tem) { json(res, 404, { ok: false, erro: 'ainda não há relação: rode a varredura completa do catálogo (fora do horário do galpão) pra ler as localizações no Bling' }); return true; }
      const corpo = Buffer.from(_relacao().csv(por), 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Length': corpo.length, 'Cache-Control': 'no-store',
        'Content-Disposition': 'attachment; filename="localizacoes-bling-' + tag.toLowerCase().replace(/[^a-z0-9]+/g, '') + '-por-' + por + '-' + String(r.feito_em).slice(0, 10) + '.csv"' });
      res.end(corpo);
      return true;
    }

    /* 04/12 — com o WMS do galpão LIGADO nesta empresa (cfg.wmsLigado, da ficha), o campo Localização do Bling é do 📍 Mapeamento
       de Estoque: ele grava as posições contadas a cada lançamento (handle.salvarLocalizacao, abaixo, chamada direto — não por
       esta rota). O painel não edita mais (a obrigatória antes de imprimir, o ✏️ da separação, o da busca) e esta rota recusa —
       a tela velha aberta ou outro cliente não gravam texto livre por cima. Desligado (a AMB): como era */
    if (method === 'POST' && p === (prefixo + '/salvar-localizacao') && cfg.wmsLigado === true) {
      json(res, 410, { ok: false, wms: true, erro: 'a localização agora é lançada no 📍 Mapeamento de Estoque (WMS) — nada foi gravado no Bling' });
      return true;
    }
    if (method === 'POST' && p === (prefixo + '/salvar-localizacao')) {
      let body = {};
      try { body = await readBody(req); } catch (e) {}
      const sku = String(body.sku || '').trim();
      const localizacao = String(body.localizacao == null ? '' : body.localizacao).trim();
      /* Codex #594: a autoria vem da sessão (cookie assinado, posto em req._op pelo portão),
         NÃO do corpo — o corpo é do cliente e dá pra trocar ou omitir. O corpo só vale de
         reserva se não houver sessão (não acontece depois do portão). */
      const op = String(req._op || body.op || '').trim();
      json(res, 200, await gravarLocalizacao(sku, localizacao, op));
      return true;
    }
    if (method === 'GET' && p === (prefixo + '/localizacoes-log')) {
      const log = readJson(LOC_LOG_FILE, []);
      json(res, 200, { ok: true, total: log.length, log: log.slice(-500).reverse() });
      return true;
    }
    if (method === 'GET' && p === (prefixo + '/separacao')) {
      const mkt = urlObj.searchParams.get('mkt');
      json(res, 200, montarSeparacao(mkt && mkt !== 'todos' ? mkt : null));
      return true;
    }
    if (method === 'GET' && p === (prefixo + '/separacao-por-pedido')) {
      const mkt = urlObj.searchParams.get('mkt');
      json(res, 200, montarSeparacaoPorPedido(mkt && mkt !== 'todos' ? mkt : null));
      return true;
    }
    if (method === 'POST' && p === (prefixo + '/reservar')) {
      const body = await readBody(req);
      const id = String(body.id || '');
      if (id && !require('./id-pedido').idPedido(id)) { json(res, 400, { ok: false, erro: 'id de pedido inválido' }); return true; }   /* 15/11 (Codex P2-1) */
      const user = String(body.user || '').trim();
      if (!id) { json(res, 400, { erro: 'id obrigatório' }); return true; }
      const r = lerReservas();
      const dono = r[id] && r[id].user;
      if (dono && user && dono !== user && !body.forcar) {   // já tem OUTRO operador nesse pedido
        json(res, 200, { ok: false, reservado_por: dono, em: r[id].em });
        return true;
      }
      r[id] = { user, em: new Date().toISOString() };
      /* 15/12 (K1, A016): a reserva que não gravou NÃO é sucesso — o painel acharia que é dono de um pedido que segue de outro */
      if (writeJson(RESERVAS_FILE, r) === false) { json(res, 503, { ok: false, erro: 'não consegui gravar a reserva (disco) — tente de novo' }); return true; }
      json(res, 200, { ok: true });
      return true;
    }
    if (method === 'POST' && p === (prefixo + '/liberar')) {
      const body = await readBody(req);
      const id = String(body.id || '');
      if (id && !require('./id-pedido').idPedido(id)) { json(res, 400, { ok: false, erro: 'id de pedido inválido' }); return true; }   /* 15/11 (Codex P2-1) */
      const r = lerReservas();
      /* 15/12 (K1, A016): só solta a reserva de QUEM pede — o operador que saiu de um pedido que outro já assumiu soltava a
         reserva do outro (e um terceiro entrava no mesmo pacote). A de outro operador fica; o painel recebe `de_outro` */
      const quem = String(body.user || '').trim();
      if (r[id] && String(r[id].user || '') !== quem) { json(res, 200, { ok: true, de_outro: r[id].user || '' }); return true; }
      if (r[id]) { delete r[id]; if (writeJson(RESERVAS_FILE, r) === false) { json(res, 503, { ok: false, erro: 'não consegui gravar (disco)' }); return true; } }
      json(res, 200, { ok: true });
      return true;
    }
    return false;
  };
  handle.salvarLocalizacao = gravarLocalizacao;
  return handle;
}

module.exports = { criar };
