'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   FATURAMENTO DO ML + CRÉDITOS DO FLEX POR EMPRESA (19/10/2026) — peça única (Fase 3 do plano multiloja).

   O faturamento oficial do ML (tarifas, anúncios, Full, devoluções — o que fica FORA do pedido) era uma função de ~180
   linhas copiada na AMB e na Girassol (diferiam só no token do ML); a distribuição dos créditos do Flex (bônus de envio
   do billing → crédito no pedido) só a AMB tinha, e a GOOD não tinha nenhuma das duas — a seção "Financeiro ML" do
   painel dela ficava vazia e a margem maior do que é. A peça nasce das funções da AMB (nivelar por cima: a Girassol
   ganha os créditos do Flex), com o que é da empresa vindo de lib/checkout/config-empresa (token do ML) e da loja
   (Supabase: empresa=eq.<loja>). A pasta entrega as peças do módulo (deps, lidas na hora da chamada).

   ⚠️ O ESTADO (_mlb e _mlcred) mora aqui e NUNCA é trocado por outro objeto — só esvaziado e preenchido de novo
   (_reset). Na cópia, a rodada fazia `_mlb = {...}`: quem tinha guardado a referência (a fábrica do painel, montada uma
   vez) ficava lendo o objeto velho e o status da tela parava no tempo.
   ───────────────────────────────────────────────────────────────────────────── */

const { _mlbCategoria, _mlbAssuntoDoCredito, _mlbDiaDaConta } = require('./ml-tarifa-categoria');
const _retomada = require('./ml-billing-retomada');
const _arquivo = require('./ml-billing-arquivo');   /* 25/12: a fatura inteira em disco — o período antigo não é baixado de novo */

/* 25/12/2026 — A AMOSTRA SEM O COMPRADOR. O status (/ml-billing-status) mostrava a linha CRUA do ML, e ela traz o apelido do comprador.
   A amostra existe pra ver os NOMES dos campos e a forma da resposta: os nomes ficam todos; o texto só aparece no campo que se sabe
   que não é de pessoa (ou se for data); campo do comprador some inteiro, número ou texto. Campo novo do ML nasce escondido. */
const _DE_PESSOA = /payer|buyer|nick|receiver_(?!shipping)|user|name|mail|phone|address|document_number|cpf|cnpj/i;
const _TEXTO_OK = new Set(['transaction_detail', 'detail_type', 'detail_sub_type', 'debited_from_operation', 'debited_from_operation_description', 'document_type', 'group', 'concept_type',
  'order_id', 'pack_id', 'shipping_id', 'operation_id', 'item_id', 'listing_type', 'category_id', 'currency_id', 'marketplace', 'status', 'key', 'date_from', 'date_to']);
function amostraSemComprador(v, chave, prof) {
  if (v == null || typeof v === 'boolean') return v;
  if (chave && _DE_PESSOA.test(chave)) return '(oculto)';
  if (typeof v === 'number') return v;
  if (typeof v === 'string') return (_TEXTO_OK.has(chave) || /^\d{4}-\d{2}-\d{2}(T[\d:.+Z-]*)?$/.test(v)) ? v : '(oculto)';
  if ((prof || 0) > 6) return '(oculto)';
  if (Array.isArray(v)) return v.slice(0, 12).map((x) => amostraSemComprador(x, chave, (prof || 0) + 1));   /* só as primeiras: é amostra (e a lista de períodos cabe) */
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, amostraSemComprador(x, k, (prof || 0) + 1)]));
}
const _amostra = (v, n) => JSON.stringify(amostraSemComprador(v)).slice(0, n);

function _reset(alvo, novo) { for (const k of Object.keys(alvo)) delete alvo[k]; return Object.assign(alvo, novo); }

function criarMlBillingDaEmpresa(empresa, extra) {
  const cfg = require('./config-empresa').configCheckout(empresa);
  const x = extra || {};
  if (typeof x.deps !== 'function') throw new Error('lib/checkout/ml-billing: falta deps (as peças do módulo da empresa)');
  const raiz = require('path').join(__dirname, '..', '..');
  const C = {
    loja: cfg.loja,
    mlTokenManager: x.mlTokenManager || (() => cfg.carregarMlTokenManager()),
  };
  const _mlb = { rodando:false, periodos:[], periodoAtual:null, linhas:0, gravadas:0, erros:0, inicio:null, fim:null, msg:'' };
  const _mlcred = { rodando:false, de:null, ate:null, no_billing:0, bonus_envio:0, sem_venda:0, ignorados_por_texto:{}, pedidos:0, gravados:0, ja_iguais:0, sem_linha_no_historico:0, erros:0, ultima_falha:null, amostra:null, inicio:null, fim:null };

  async function mlBillingSync(maxPeriodos, opcoes) {
    const { CACHE_DIR, readJson, writeJson, fetch, path } = x.deps();
    const MLB_FILE = () => path.join(CACHE_DIR, '_ml_billing.json');
    if (_mlb.rodando) return _mlb;
    /* 24/12: a rodada que um deploy (ou um erro) interrompeu CONTINUA — pula os períodos que já vieram inteiros e segue os
       que faltam (lib/checkout/ml-billing-retomada). `opcoes`: { soRetomar } (o tiro pós-boot: sem pendente, não faz nada) e
       { doZero } (a rota: ignora a pendente). */
    const RODADA_FILE = path.join(CACHE_DIR, _retomada.ARQUIVO);
    const _dec = _retomada.decidir(readJson(RODADA_FILE, null), maxPeriodos, opcoes);
    if (!_dec.rodar) return _mlb;
    maxPeriodos = _dec.pedidos;
    const _feitos = _dec.feitos.slice();
    let tokenML = null;
    try { const { garantirTokenML } = C.mlTokenManager(); tokenML = await garantirTokenML(); }
    catch (e) { _mlb.msg = 'sem token ML: ' + e.message; console.log('[ML-BILLING] \u2717 ' + _mlb.msg); return _mlb; }
    const H = { headers: { Authorization: 'Bearer ' + tokenML } };
    const dorme = ms => new Promise(r => setTimeout(r, ms));   // 02/08: faltava aqui — quebrava antes da 2ª tentativa
    _reset(_mlb, { rodando:true, periodos:[], periodoAtual:null, linhas:0, gravadas:0, erros:0, inicio:new Date().toISOString(), fim:null, msg:'' });

    const base = readJson(MLB_FILE(), { tarifas: {}, porDia: {}, atualizado: null });
    base.tarifas = base.tarifas || {}; base.porDia = base.porDia || {};
    try { writeJson(RODADA_FILE, _retomada.registro(_dec, _feitos)); } catch (e) {}
    if (_dec.retomada) console.log('[ML-BILLING] retomando a rodada de ' + _dec.inicio + ' (' + _dec.pedidos + ' período(s) pedidos; já inteiros: ' + (_feitos.join(', ') || 'nenhum') + ')');
    try {
      // 02/08: a 1\u00aa tentativa levou 422 (o ML recusou os par\u00e2metros). Em vez de morrer, testamos as
      // variantes documentadas e GUARDAMOS a resposta de cada uma \u2014 assim o erro aparece no status.
      // 02/08: o ML respondeu "Missing required parameter <document_type>" — ele é OBRIGATÓRIO,
      // ao contrário do que a doc dava a entender. Agora vai em todas as variantes.
      /* 24/12: a lista é pedida de 12 em 12 (o que o ML já aceitou); quem quer mais que isso recebe o resto pelo offset, logo abaixo */
      const _limLista = Math.min(12, maxPeriodos);
      const tentativas = [
        'https://api.mercadolibre.com/billing/integration/monthly/periods?group=ML&document_type=BILL&offset=0&limit=' + _limLista,
        'https://api.mercadolibre.com/billing/integration/monthly/periods?group=ML&document_type=BILL',
        'https://api.mercadolibre.com/billing/integration/monthly/periods?document_type=BILL&group=ML&limit=' + _limLista,
        'https://api.mercadolibre.com/billing/monthly/periods?group=ML&document_type=BILL'
      ];
      let dp = null;
      _mlb.tentativas = [];
      for (const u of tentativas) {
        let st = 0, corpo = '';
        try {
          const rp = await fetch(u, H);
          st = rp.status;
          // 02/08 — BUG MEU: eu cortava em 400 chars ANTES de fazer o parse, e o JSON chegava picado
          // (a API respondeu 200 e mesmo assim eu dizia "nenhuma variante respondeu"). Agora guardo o
          // corpo INTEIRO pra interpretar e só corto na hora de mostrar no diagnóstico.
          const inteiro = await rp.text().catch(() => '');
          corpo = inteiro.slice(0, 400);
          if (rp.ok) { try { dp = JSON.parse(inteiro); corpo = _amostra(dp, 400); } catch (e) { dp = null; corpo = 'JSON inv\u00e1lido (' + inteiro.length + ' caracteres)'; } }
        } catch (e) { corpo = String(e.message || e).slice(0, 200); }
        _mlb.tentativas.push({ url: u.replace('https://api.mercadolibre.com', ''), status: st, resposta: corpo });
        console.log('[ML-BILLING] ' + st + ' \u2190 ' + u.replace('https://api.mercadolibre.com', '') + (st !== 200 ? (' :: ' + corpo.slice(0, 180)) : ''));
        if (dp) break;
        await dorme(600);
      }
      if (!dp) throw new Error('nenhuma variante do endpoint de per\u00edodos respondeu \u2014 veja "tentativas" no status');
      const _chavesDe = (d0) => ((d0 && (d0.results || d0.periods || d0.data || (Array.isArray(d0) ? d0 : []))) || [])
        .map(x => (typeof x === 'string' ? x : (x.key || x.period_key || x.period || x.date_key || null)))
        .filter(x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x));
      const periodos = _chavesDe(dp);
      if (!periodos.length) { _mlb.amostra_periodos = _amostra(dp, 500); }
      /* 24/12 — A LISTA QUE VEM CORTADA. Na AMBTotal, pedidos 12 períodos: a 1ª variante levou "400 … Http status error with code 429"
         (o limite do ML) e a 2ª, sem `limit`, devolveu só 6 dos 10 que a conta tem (`"limit":6,"total":10`). A rodada lia 6 e se dava
         por completa, e o "primeiro período da conta" era gravado como 08/2026 (é 04/2026) — o DRE lê essa marca pra saber de quando
         não há fatura. O ML diz quantos períodos a conta tem (`total`): faltando, pede o resto pelo `offset`; e a marca do primeiro
         período só é gravada com a lista INTEIRA da conta em mãos. Sem `total` na resposta, não se sabe: nada de marca. */
      const _total = (dp && !Array.isArray(dp) && dp.total != null && Number.isFinite(Number(dp.total))) ? Number(dp.total) : null;
      const _querN = _total == null ? maxPeriodos : Math.min(maxPeriodos, _total);
      for (let t = 0; _total != null && periodos.length > 0 && periodos.length < _querN && t < 6; t++) {
        const u = 'https://api.mercadolibre.com/billing/integration/monthly/periods?group=ML&document_type=BILL&offset=' + periodos.length + '&limit=' + Math.min(12, _querN - periodos.length);
        let st = 0, inteiro = '';
        try { const rp = await fetch(u, H); st = rp.status; inteiro = await rp.text().catch(() => ''); } catch (e) { inteiro = String(e.message || e).slice(0, 200); }
        _mlb.tentativas.push({ url: u.replace('https://api.mercadolibre.com', ''), status: st, resposta: (st >= 200 && st < 300) ? '(' + inteiro.length + ' caracteres)' : inteiro.slice(0, 400) });
        console.log('[ML-BILLING] ' + st + ' \u2190 ' + u.replace('https://api.mercadolibre.com', '') + ' (o resto da lista de per\u00edodos)');
        if (st === 429 || (st === 400 && /code 429/.test(inteiro))) { _mlb.msg = 'aguardando limite do ML (lista de per\u00edodos)'; await dorme(65000); continue; }   /* o limite do ML: espera e pede de novo */
        let mais = []; if (st >= 200 && st < 300) { try { mais = _chavesDe(JSON.parse(inteiro)); } catch (e) { mais = []; } }
        const novos = mais.filter(k => !periodos.includes(k));
        if (!novos.length) break;   /* erro, ou o ML não tem mais o que dar: a lista fica como está (e é tratada como incompleta) */
        for (const k of novos) periodos.push(k);
        await dorme(600);
      }
      /* 24/12 (AMBTotal, o tiro dos 25 min pós-boot): pedidos 3, a 1ª consulta levou o limite do ML e a reserva, sem `limit`, devolveu 6 —
         os 6 eram lidos (o dobro de chamadas, justo quando o ML já estava recusando). A lista vem do mais novo pro mais antigo: fica o pedido. */
      if (periodos.length > maxPeriodos) periodos.length = maxPeriodos;
      const _listaInteira = _total == null || periodos.length >= _querN;   /* veio tudo o que foi pedido (ou tudo o que a conta tem)? */
      if (!_listaInteira) console.log('[ML-BILLING] a lista de per\u00edodos veio incompleta: ' + periodos.length + ' de ' + _querN + ' \u2014 a rodada fica pendente');
      _mlb.periodos = periodos.slice();
      console.log('[ML-BILLING] ' + periodos.length + ' per\u00edodo(s): ' + periodos.join(', '));

      /* (Codex #1663) os alvos da rodada: o que o ML lista agora + o que era alvo quando ela começou e ainda falta (a lista anda) */
      const _alvos = _retomada.alvosDaRodada(_dec, periodos);
      try { writeJson(RODADA_FILE, _retomada.registro(_dec, _feitos, _alvos)); } catch (e) {}
      /* os primeiros erros da rodada, pro status (sem isto só se via a contagem) */
      const _guardaErro = (periodo, url, st, corpo) => { _mlb.erros_lista = _mlb.erros_lista || []; if (_mlb.erros_lista.length < 8) _mlb.erros_lista.push({ periodo, url: String(url).replace('https://api.mercadolibre.com', ''), status: st, resposta: String(corpo || '').slice(0, 300) }); };
      for (const key of _alvos) {
        if (_feitos.includes(key)) continue;   /* 24/12: já veio inteiro nesta mesma rodada, antes da interrupção */
        let _esperasLimite = 0;
        const _guardado = (opcoes && opcoes.baixar) ? null : _arquivo.lerAntigo(CACHE_DIR, key, periodos), _gaveta = _arquivo.gaveta((k) => _DE_PESSOA.test(k));
        if (_guardado) console.log('[ML-BILLING] ' + key + ' lido do disco (baixado em ' + _guardado.lido_em + ')');
        _mlb.periodoAtual = key; const errosAntes = _mlb.erros; let chegouAoTeto = false; const comecouEm = _guardado ? _guardado.lido_em : new Date().toISOString();   /* (a marca é de quando a leitura COMEÇOU: a que atravessa a meia-noite não leu o dia novo) */
        // 02/08: BILL e CREDIT_NOTE devolveram exatamente o MESMO conjunto (mesmo total, mesmo
        // last_id) \u2014 pedir os dois s\u00f3 gastava metade da cota de 5/min \u00e0 toa.
        for (const docType of ['BILL']) {
          let fromId = 0;
          for (let p = 0; p < 60; p++) {
            const u = 'https://api.mercadolibre.com/billing/integration/periods/key/' + key + '/group/ML/details' +
                      '?document_type=' + docType + '&limit=1000&from_id=' + fromId;
            const r = _guardado ? { ok: true, status: 200, text: async () => _guardado.pagina(p) } : await fetch(u, H);
            // 02/08: eu engolia o 404 em sil\u00eancio \u2014 dava "0 linhas, 0 erros" e parecia travado.
            // Agora a 1\u00aa resposta de cada per\u00edodo fica guardada no status, com url, c\u00f3digo e corpo.
            const bruto = await r.text().catch(() => '');
            let _det = null;   /* a resposta boa entra depois de interpretada, sem o comprador (25/12) */
            if (p === 0) {
              _mlb.detalhes = _mlb.detalhes || [];
              if (_mlb.detalhes.length < 4) _mlb.detalhes.push(_det = { url: u.replace('https://api.mercadolibre.com',''), status: r.status, resposta: r.ok ? '(' + bruto.length + ' caracteres)' : bruto.slice(0, 500) });
            }
            /* 24/12 — O LIMITE DO ML TAMBÉM VEM COMO 400. A Girassol e a GOOD rodaram juntas e terminaram com 3 e 4 períodos em erro; o
               status só dizia "erros: 4". Na lista de períodos o ML já tinha respondido o limite como `400 … "Http status error with
               code 429"` (não como 429): aqui isso caía em erro e o período ficava pra trás. Agora os dois são espera, com teto (15
               esperas por período, ~16 min — o 429 puro esperava pra sempre, com a rodada presa em "rodando"); e o erro que sobrar
               fica guardado no status (`erros_lista`), pra se ver O QUE o ML respondeu em vez de adivinhar. */
            if ((r.status === 429 || (r.status === 400 && /code 429/.test(bruto))) && _esperasLimite < 15) {   // 02/08: estourou o teto \u2014 espera e repete a MESMA p\u00e1gina
              _esperasLimite++;
              console.log('[ML-BILLING] ' + r.status + ' (limite) no ' + key + ' \u2014 aguardando 65s');
              _mlb.msg = 'aguardando limite do ML (' + key + ')';
              await dorme(65000); p--; continue;
            }
            if (!r.ok) { _guardaErro(key, u, r.status, bruto); _mlb.erros++; console.log('[ML-BILLING] detalhe ' + r.status + ' \u2190 ' + u.replace('https://api.mercadolibre.com','') + ' :: ' + bruto.slice(0,200)); break; }
            let d = null; try { d = JSON.parse(bruto); } catch (e) { d = null; }
            if (_det && d) _det.resposta = _amostra(d, 500);
            if (!d) { _guardaErro(key, u, r.status, 'resposta que não é JSON (' + bruto.length + ' caracteres)'); _mlb.erros++; break; }
            const its = (d && (d.results || d.details || d.data)) || [];
            if (!_guardado) _gaveta.pagina(d);
            if (!its.length) break;
            // 02/08 \u2014 EXTRATOR ADAPTATIVO. A API leu 3.850 linhas mas gravou 0: os nomes dos campos
            // n\u00e3o eram os que eu supus. Em vez de chutar de novo, procuramos por PADR\u00c3O de nome, e
            // guardamos uma amostra crua do 1\u00ba item pra conferir. Nada se perde por falta de id: se
            // n\u00e3o houver, criamos um a partir do per\u00edodo + posi\u00e7\u00e3o.
            if (!_mlb.amostra_item && its[0]) _mlb.amostra_item = _amostra(its[0], 900);
            // 02/08 \u2014 FORMATO REAL (visto na amostra): os campos vivem ANINHADOS.
            //   charge_info: { detail_id, transaction_detail, detail_amount, detail_type, detail_sub_type, creation_date_time }
            //   sales_info / shipping_info / items_info: dados da venda e do envio (null em tarifa de per\u00edodo)
            // O extrator antigo s\u00f3 olhava o n\u00edvel de cima \u2014 por isso gravou 9.248 linhas com valor 0.
            for (const it of its) {
              const ci = it.charge_info || {}, si = it.sales_info || {}, sh = it.shipping_info || {};
              const idT = String(ci.detail_id || ci.charge_id || '');
              if (!idT) continue;
              let val = Number(ci.detail_amount != null ? ci.detail_amount : ci.charge_amount) || 0;
              const txt = String(ci.transaction_detail || ci.detail_sub_type || '');
              const tipo = String(ci.detail_type || '').toUpperCase();
              // bonifica\u00e7\u00e3o/cancelamento entra NEGATIVO (\u00e9 tarifa que o ML devolveu)
              if (tipo && tipo !== 'CHARGE') val = -Math.abs(val);
              else if (/cancelamento|bonifica/i.test(txt)) val = -Math.abs(val);
              const dia = String(si.sale_date_time || si.date_created || ci.creation_date_time || '').slice(0, 10);
              // 02/08 \u2014 o n\u00famero da venda n\u00e3o estava sendo guardado (a rota de ca\u00e7a deu 0). Eu tinha
              // chutado os nomes dentro de sales_info sem nunca ter visto um. Agora: procura em
              // QUALQUER n\u00edvel um campo cujo nome lembre venda/pedido e cujo valor seja um id longo.
              let ord = String(si.order_id || si.sale_id || si.pack_id || sh.shipment_id || '') || null;
              if (!ord) {
                const cacar = (obj, prof) => {
                  if (!obj || typeof obj !== 'object' || prof > 3) return null;
                  for (const [k, v] of Object.entries(obj)) {
                    if (v == null) continue;
                    if (typeof v === 'object') { const r = cacar(v, prof + 1); if (r) return r; continue; }
                    const sv = String(v);
                    if (/order|sale|venta|venda|pack|operation/i.test(k) && /^\d{8,}$/.test(sv)) return sv;
                  }
                  return null;
                };
                ord = cacar(it, 0);
              }
              // guarda uma amostra de item COM venda \u2014 a primeira que peguei era tarifa de per\u00edodo,
              // com sales_info nulo, e por isso eu n\u00e3o enxergava os nomes reais
              if (!_mlb.amostra_venda && (it.sales_info || ord)) _mlb.amostra_venda = _amostra(it, 1100);
              // 02/08 \u2014 guarda tamb\u00e9m o PACK. O ML manda order_id e pack_id DIFERENTES pra mesma
              // venda; quando \u00e9 carrinho, o Bling grava o PACK em numero_loja. Sem os dois, o ca\u00e7ador
              // acusou 5.012 faltando quando o buraco real \u00e9 de ~635.
              const pk = String((sh && (sh.pack_id || sh.packId)) || '') || null;
              base.tarifas[idT] = { d: dia, v: Math.round(val * 100) / 100, c: _mlbCategoria(txt),
          /* 30/09 — o ASSUNTO do crédito: "Anulación del cargo por campaña de publicidad" tem
             categoria `credito` e perde o "publicidade". Sem isto não dá pra casar a cobrança
             de Ads com o estorno dela, e o estorno some da fatura do cartão. */
          a: _mlbAssuntoDoCredito(txt) || undefined, e: ci.charge_bonified_id ? String(ci.charge_bonified_id) : undefined, o: ord, p: (pk && pk !== ord ? pk : null),
                /* 23/12: na linha de ENVIO, quanto do envio o COMPRADOR pagou (`rc`) e de qual envio (`s`) — a fatura cobra o envio inteiro e essa
                   parte volta no pagamento; quem desconta é lib/ml-billing-mapa › novoSomador */
                rc: (_mlbCategoria(txt) === 'frete' && Number(sh.receiver_shipping_cost) > 0) ? Math.round(Number(sh.receiver_shipping_cost) * 100) / 100 : undefined,
                s: (sh.shipping_id || sh.shipment_id) ? String(sh.shipping_id || sh.shipment_id) : undefined,
                t: txt.slice(0, 90),   /* 02/09: era 60 e cortava descrições no meio — 'ICMS-DIFAL' virava 'ICMS-DIFA' e a regra não casava */
                /* 02/09 — o ML diz em cada tarifa se ela foi descontada na venda (YES) ou vai
                   pra fatura do cartão (NO). É o que separa "custo do pedido" de "débito
                   mensal", e o dono pediu um card com a composição da fatura. Antes era
                   deduzido pela categoria; agora vem da fonte. */
                cartao: String(ci.debited_from_operation || '').toUpperCase() === 'NO' };
              _mlb.gravadas++;
            }
            _mlb.linhas += its.length;
            const last = d.last_id || (its[its.length - 1] && (its[its.length - 1].detail_id || its[its.length - 1].id));
            if (!last || String(last) === String(fromId)) break;
            fromId = last; if (p === 59) chegouAoTeto = true;   /* 60 páginas e ainda havia mais: o período não veio inteiro */
            // 02/08: o ML respondeu "Rate limit exceeded: 5 requests per minute" neste endpoint.
            // 13s entre p\u00e1ginas mant\u00e9m folga dentro do teto.
            if (!_guardado) await dorme(13000);
          }
        }
        // 02/08: grava A CADA PER\u00cdODO. Antes s\u00f3 no fim \u2014 um deploy no meio de 50 min perdia tudo.
        /* 23/12 (Codex #1581): qual período veio INTEIRO, e quando — a rodada da noite só relê os 2 ou 3 últimos, então uma marca só pro arquivo
           todo diria "completo" de um mês antigo que ficou pela metade */
        const _veioInteiro = _mlb.erros === errosAntes && !chegouAoTeto;
        if (_veioInteiro) { base.periodos_ok = base.periodos_ok || {}; base.periodos_ok[key] = comecouEm; }
        if (_veioInteiro && !_guardado) _gaveta.guardar(CACHE_DIR, key, comecouEm);
        try { const pd0 = {}; for (const t of Object.values(base.tarifas)) { if (!t.d) continue;
                const dc = _mlbDiaDaConta(t, base.tarifas); if (!pd0[dc]) pd0[dc] = {}; pd0[dc][t.c] = Math.round(((pd0[dc][t.c] || 0) + t.v) * 100) / 100; }
              base.porDia = pd0; base.atualizado = new Date().toISOString();
              /* (Codex #1663) o writeJson de produção devolve false quando não grava (não lança): sem as linhas em disco o período NÃO é feito */
              const _gravou = writeJson(MLB_FILE(), base) !== false;
              console.log('[ML-BILLING] ' + key + (_gravou ? ' gravado (' : ' NÃO gravado em disco (') + Object.keys(base.tarifas).length + ' tarifas)');
              /* 24/12: só DEPOIS de as linhas do período estarem em disco ele conta como feito (um deploy entre uma coisa e outra o relê) */
              if (_veioInteiro && _gravou) { _feitos.push(key); writeJson(RODADA_FILE, _retomada.registro(_dec, _feitos, _alvos)); } } catch (e) {}
        if (!_guardado) await dorme(13000);
      }
      // resumo por DIA e categoria — é isso que os cards vão ler
      const porDia = {};
      for (const t of Object.values(base.tarifas)) {
        if (!t.d) continue;
        /* Codex #317 r2: reclassificar só aqui não bastava — _mapasBilling() e o backfill direto
           leem o campo GRAVADO (t.c), então o custo por pedido continuaria errado. Agora o
           próprio registro é atualizado, e todos os consumidores passam a enxergar a categoria
           nova. A sincronização só busca 3 períodos, então sem isto a tarifa antiga ficaria em
           'outros' para sempre. */
        if (t.t) {
              const nc = _mlbCategoria(t.t); if (nc !== t.c) t.c = nc;
              /* Codex #541 (P2): o ASSUNTO do crédito só era gravado na coleta nova, e o
                 agendador pede poucos períodos — um estorno de Ads antigo ficaria como `credito`
                 genérico e o cruzamento diria ZERO pra um mês passado. O texto original está
                 guardado em `t.t`, então dá pra recalcular aqui, sem consultar o ML. */
              const na = _mlbAssuntoDoCredito(t.t);
              if (na) { if (t.a !== na) t.a = na; } else if (t.a) { delete t.a; }
            }
      }
      /* 23/12: em dois passes — o estorno procura a cobrança dele, que tem que já estar com a categoria de hoje */
      for (const t of Object.values(base.tarifas)) {
        if (!t.d) continue;
        const dc = _mlbDiaDaConta(t, base.tarifas);
        if (!porDia[dc]) porDia[dc] = {};
        porDia[dc][t.c] = Math.round(((porDia[dc][t.c] || 0) + t.v) * 100) / 100;
      }
      base.porDia = porDia; base.atualizado = new Date().toISOString();
      /* 23/12: o período mais antigo que a conta tem (antes dele não há fatura a ler) */
      /* 24/12: só com TODOS os períodos da conta listados (`total`) — a lista cortada gravava como primeiro um período do meio */
      if (periodos.length && _total != null && periodos.length >= _total) base.periodo_primeiro = periodos.slice().sort()[0];
      const _gravouFim = writeJson(MLB_FILE(), base) !== false;
      /* 24/12: a rodada só se encerra com TODOS os alvos inteiros E gravados; faltando algum (erro no ML, disco), fica pendente e a próxima chamada o tenta */
      if (_gravouFim && _listaInteira && _retomada.terminou(_alvos, _feitos)) { try { writeJson(RODADA_FILE, Object.assign(_retomada.registro(_dec, _feitos, _alvos), { fim: new Date().toISOString() })); } catch (e) {} }
      _mlb.msg = 'conclu\u00eddo';
    } catch (e) { _mlb.msg = 'erro: ' + (e.message || e); _mlb.erros++; console.log('[ML-BILLING] \u2717 ' + e.message); }
    _mlb.rodando = false; _mlb.fim = new Date().toISOString(); _mlb.periodoAtual = null;
    console.log('[ML-BILLING] fim \u2014 ' + _mlb.gravadas + ' tarifa(s) de ' + _mlb.linhas + ' lidas | erros ' + _mlb.erros);
    // créditos de envio Flex recém-baixados → distribui no histórico (45 dias; o ano roda pela rota)
    try { const hj9 = new Date(), d45 = new Date(Date.now() - 45 * 86400000); const iso9 = x => x.toISOString().slice(0, 10); aplicarCreditosFlex(iso9(d45), iso9(hj9)).catch(() => {}); } catch (e) {}
    return _mlb;
  }

  function _ehBonusEnvio(tf) {
    if (!tf || tf.c !== 'credito') return false;
    const tx = String(tf.t || '');
    return /bonifica/i.test(tx) && /(envio|env[ií]o|flex)/i.test(tx);
  }

  async function aplicarCreditosFlex(de, ate) {
    const { CACHE_DIR, CONFERIDOS_FILE, readJson, writeJson, path, supaReq } = x.deps();
    if (_mlcred.rodando) return _mlcred;
    _reset(_mlcred, { rodando:true, de:de||null, ate:ate||null, no_billing:0, bonus_envio:0, sem_venda:0, ignorados_por_texto:{}, pedidos:0, gravados:0, ja_iguais:0, sem_linha_no_historico:0, erros:0, ultima_falha:null, amostra:null, inicio:new Date().toISOString(), fim:null });
    try {
      const arq = readJson(path.join(CACHE_DIR, '_ml_billing.json'), null);
      const tarifas = Object.values((arq && arq.tarifas) || {});
      // passe 0: mapa order→pack com TODAS as tarifas (o pack nem sempre vem no próprio crédito)
      const mapaPack = {};
      for (const tf of tarifas) { if (tf && tf.o && tf.p) mapaPack[String(tf.o)] = String(tf.p); }
      const chavesDe = (tf) => {
        const ks = new Set();
        if (tf.o) { ks.add(String(tf.o)); const pk = mapaPack[String(tf.o)]; if (pk) ks.add(pk); }
        if (tf.p) ks.add(String(tf.p));
        return [...ks];
      };
      // passe 1: seleciona as vendas AFETADAS (bônus com data dentro da janela pedida)
      const afetadas = new Set();
      for (const tf of tarifas) {
        if (!tf || tf.c !== 'credito') continue;
        _mlcred.no_billing++;
        if (!_ehBonusEnvio(tf)) {
          const ch0 = chavesDe(tf);
          if (ch0.length) { const k0 = String(tf.t || '(sem texto)').slice(0, 60); _mlcred.ignorados_por_texto[k0] = (_mlcred.ignorados_por_texto[k0] || 0) + 1; }
          continue;
        }
        _mlcred.bonus_envio++;
        const dia = String(tf.d || '');
        if (de && dia && dia < de) continue;
        if (ate && dia && dia > ate) continue;
        const ch = chavesDe(tf);
        if (!ch.length) { _mlcred.sem_venda++; continue; }
        if (!_mlcred.amostra) _mlcred.amostra = { venda: ch[0], valor: Math.abs(Number(tf.v) || 0), texto: tf.t || null, dia: dia };
        for (const c of ch) afetadas.add(c);
      }
      // passe 2: pra cada venda afetada, soma TODOS os bônus dela no billing (sem janela) — regra 3
      const somaPorChave = {};
      for (const tf of tarifas) {
        if (!_ehBonusEnvio(tf)) continue;
        const val = Math.abs(Number(tf.v) || 0);
        if (!(val > 0)) continue;
        const ch = chavesDe(tf).filter(c => afetadas.has(c));
        if (!ch.length) continue;
        // o mesmo crédito indexado em order E pack conta UMA vez por venda: registra o objeto
        for (const c of ch) { (somaPorChave[c] = somaPorChave[c] || new Set()).add(tf); }
      }
      // b56 (venda 3235, 12/08): o /costs do ML às vezes responde SEM a compensação nos primeiros
      // dias (a rodada das 04:40 re-pescou, veio vazio, e o costs_ok até APAGOU o crédito) — mas o
      // BILLING já tem o bônus. Só que esta função gravava SÓ no Supabase, e o card do DIA lê o
      // arquivo LOCAL. Agora o crédito do billing carimba TAMBÉM conferidos.json e _vendas_dia.json.
      const confL = readJson(CONFERIDOS_FILE, {});
      const idxConf = {};
      for (const [cidL, cL] of Object.entries(confL)) {
        for (const chL of [cL && cL.ml_order, cL && cL.ml_pack, cL && cL.numero_loja]) { if (chL && idxConf[String(chL)] === undefined) idxConf[String(chL)] = cidL; }
      }
      // Codex PR#40: num carrinho, somaPorChave tem o PACK (total) e as orders (parciais), e os
      // dois aliases apontam pro MESMO conferido — resolver por REGISTRO, com o pack canônico
      // vencendo (parcial nunca sobrescreve total). credPorNL alimenta o _vendas_dia no fim.
      const credPorCid = {};   // cid → { cred, ehPack }
      const credPorNL = {};    // numero_loja → cred (pro merge tardio do _vendas_dia)
      let mudouConf = false;
      _mlcred.carimbados_local = 0;
      for (const nl of Object.keys(somaPorChave)) {
        let cred = 0; for (const tf of somaPorChave[nl]) cred += Math.abs(Number(tf.v) || 0);
        cred = Math.round(cred * 100) / 100;
        if (!(cred > 0)) continue;
        _mlcred.pedidos++;
        credPorNL[String(nl)] = Math.max(credPorNL[String(nl)] || 0, cred);
        const cidL2 = idxConf[String(nl)];
        if (cidL2 && confL[cidL2]) {
          const ehPack = String(confL[cidL2].ml_pack || '') === String(nl);
          const atual = credPorCid[cidL2];
          if (!atual || (ehPack && !atual.ehPack) || (ehPack === !!atual.ehPack && cred > atual.cred)) credPorCid[cidL2] = { cred, ehPack };
        }
        try {
          const rG = await supaReq(C.loja, 'GET', 'vendas_historico?empresa=eq.' + C.loja + '&canal=eq.ml&numero_loja=eq.' + encodeURIComponent(nl) + '&select=id,credito_ml&order=id.asc&limit=1', null);
          let lin = null;
          try { const arr = JSON.parse(rG.body || '[]'); lin = Array.isArray(arr) ? arr[0] : null; } catch (e) {}
          if (!rG.ok) { _mlcred.erros++; _mlcred.ultima_falha = 'GET ' + nl + ' status ' + rG.status + ' ' + String(rG.body || rG.erro || '').slice(0, 160); continue; }
          if (!lin) { _mlcred.sem_linha_no_historico++; continue; }
          if (lin.credito_ml != null && Math.abs(Number(lin.credito_ml) - cred) < 0.005) { _mlcred.ja_iguais++; continue; }
          const rP = await supaReq(C.loja, 'PATCH', 'vendas_historico?id=eq.' + encodeURIComponent(lin.id), { credito_ml: cred });
          if (rP.ok) _mlcred.gravados++;
          else { _mlcred.erros++; _mlcred.ultima_falha = 'PATCH ' + nl + ' status ' + rP.status + ' ' + String(rP.body || rP.erro || '').slice(0, 200); }
        } catch (e) { _mlcred.erros++; _mlcred.ultima_falha = String(e.message || e).slice(0, 160); }
        await new Promise(r5 => setTimeout(r5, 90));
      }
      for (const [cidC, rC] of Object.entries(credPorCid)) {
        // Codex PR#40 2ª leva: a FONTE atualiza mesmo com o valor igual — sem o carimbo 'billing',
        // a guarda do salvar não protege este crédito e o próximo /costs vazio o apagaria
        if (confL[cidC] && (Math.abs(Number(confL[cidC].credito_ml || 0) - rC.cred) >= 0.005 || confL[cidC].credito_fonte !== 'billing')) {
          confL[cidC].credito_ml = rC.cred; confL[cidC].credito_fonte = 'billing'; mudouConf = true; _mlcred.carimbados_local++;
        }
      }
      if (mudouConf) {
        try {
          // re-read anti-corrida (mesmo padrão da rota de massa): o bipe pode ter mexido no arquivo
          const confF = readJson(CONFERIDOS_FILE, {});
          let algum = false;
          // Codex PR#40 2ª leva: só os ids RECALCULADOS nesta rodada — varrer o confL inteiro
          // re-imporia snapshots billing velhos por cima do que outro writer gravou no meio
          for (const [cidF, rF] of Object.entries(credPorCid)) {
            if (confF[cidF] && (Math.abs(Number(confF[cidF].credito_ml || 0) - rF.cred) >= 0.005 || confF[cidF].credito_fonte !== 'billing')) { confF[cidF].credito_ml = rF.cred; confF[cidF].credito_fonte = 'billing'; algum = true; }
          }
          if (algum) writeJson(CONFERIDOS_FILE, confF);
        } catch (e) {}
      }
      // Codex PR#40 (P1): o vendasSync de 5min reescreve _vendas_dia no meio da rodada — re-lê
      // AGORA e mescla SÓ os créditos calculados, nunca o snapshot inteiro de minutos atrás
      try {
        const vdPathL = path.join(CACHE_DIR, '_vendas_dia.json');
        const vdF = readJson(vdPathL, {});
        let mudouVdF = false;
        for (const vF of Object.values(vdF)) {
          const cF = credPorNL[String((vF && vF.numero_loja) || '')];
          if (cF && Math.abs(Number(vF.credito_ml || 0) - cF) >= 0.005) { vF.credito_ml = cF; mudouVdF = true; }
        }
        if (mudouVdF) writeJson(vdPathL, vdF);
      } catch (e) {}
    } catch (e) { _mlcred.erros++; _mlcred.ultima_falha = String(e.message || e).slice(0, 160); }
    _mlcred.rodando = false; _mlcred.fim = new Date().toISOString();
    console.log('[ML-CREDITOS] fim — ' + _mlcred.gravados + ' gravado(s) de ' + _mlcred.pedidos + ' venda(s) com bônus | ignorados (outros créditos): ' + Object.values(_mlcred.ignorados_por_texto).reduce((a, b) => a + b, 0) + ' | erros: ' + _mlcred.erros);
    return _mlcred;
  }

  /* Codex #720: aplicarCreditosFlex devolve na hora se já há uma distribuição rodando — um backfill que termina nessa janela
     perderia a redistribuição do período dele (a troca apagou o credito_ml). Aqui o pedido ESPERA a rodada em curso e roda
     depois, uma de cada vez, na ordem em que chegaram. */
  let _filaFlex = Promise.resolve();
  function aplicarCreditosFlexNaFila(de, ate) {
    const p = _filaFlex.then(async () => {
      while (_mlcred.rodando) await new Promise(r => setTimeout(r, 1000));
      return aplicarCreditosFlex(de, ate);
    });
    _filaFlex = p.catch(() => {});
    return p;
  }

  /* os mapas do faturamento (comissão e frete por pedido) que o BACKFILL usa — os mesmos que a AMB e a Girassol montavam
     cada uma na sua cópia (lib/ml-billing-mapa sobre o _ml_billing.json DA EMPRESA). Codex #720: a GOOD passava null e
     reconstruía o histórico sem o faturamento oficial. */
  async function mapasBilling() {
    const { CACHE_DIR } = x.deps();
    const m = await require('../ml-billing-mapa').mapas(CACHE_DIR);
    return { com: (m && m.com) || {}, fre: (m && m.fre) || {} };
  }

  return { mlBillingSync, aplicarCreditosFlex, aplicarCreditosFlexNaFila, mapasBilling, _mlb, _mlcred, empresa: cfg.loja };
}

module.exports = { criarMlBillingDaEmpresa };
