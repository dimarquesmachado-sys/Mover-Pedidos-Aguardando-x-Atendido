'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   FRETE MAGALU (coparticipação) — primeira fatia da desduplicação dos checkouts
   (11/09/2026).

   Estas 209 linhas eram BYTE A BYTE iguais em amb-checkout-offline/index.js e
   girassol-backup-offline/gbo-app.js. Medição do dia: os dois arquivos têm 85%
   de linhas idênticas (~5.900), e todo conserto precisava ser espelhado à mão —
   foi assim o dia inteiro de ontem e hoje ("espelhado nas 2 empresas" em cada
   commit). Com o CNPJ novo a caminho, isso vira 4 lugares por bug.

   A regra do dono pra peça nova é código ÚNICO com a empresa como parâmetro.
   Aqui é o mesmo princípio aplicado ao que já existe: o módulo não conhece
   empresa nenhuma — recebe o que muda (pasta de cache, acesso ao Bling) por
   injeção, e devolve as mesmas funções que o checkout já chamava, com os mesmos
   nomes, pra troca ser invisível.

   Fatia deliberadamente pequena: sem rota, sem estado compartilhado com o resto
   do arquivo, e com as duas cópias provadas idênticas antes de mexer.
   ──────────────────────────────────────────────────────────────────────────── */

const path = require('path');

function criar(deps) {
  const { CACHE_DIR, readJson, writeJson, blingGet, resolverProdutoPorSku } = deps;
  const existeArquivo = typeof deps.existeArquivo === 'function' ? deps.existeArquivo : ((arq) => { try { return require('fs').existsSync(arq); } catch (e) { return true; } });   /* 24/12/2026: pro saneamento do banco por SKU distinguir ausente de ilegível */
  for (const [nome, v] of Object.entries({ CACHE_DIR, readJson, writeJson, blingGet, resolverProdutoPorSku })) {
    if (v == null) throw new Error('lib/checkout/magalu-frete: falta a dependência ' + nome);
  }

  // ─── FRETE MAGALU (coparticipação) ─────────
  /* 25/12/2026: a tabela, a faixa de peso, os 4% abaixo de R$ 79 e o nível de despacho de cada mês saíram daqui — a regra é uma só, em
     ./magalu-frete-pacote (e a política do Magalu, em lib/magalu-cobrancas). Aqui ficam o banco por SKU, as medidas do cadastro e a venda do dia. */
  const REGRA = require('./magalu-frete-pacote');

  // banco por SKU: média do frete REAL conforme os pedidos liquidam (fonte auto-corretiva).
  /* 24/12/2026 (Codex, #1741): o banco é a média da coparticipação COBRADA (> 0). O pedido liquidado com coparticipação
     ZERO não é amostra: zero não é do produto, é da REGRA (abaixo de R$ 79, VAPT — lib/magalu-cobrancas), e a média de
     "R$ 10 e R$ 0" daria R$ 5, errado nos dois casos. Os leitores (lib/checkout/magalu-frete-pacote) também só aceitam
     média > 0. O previsto do pedido que não vai pagar coparticipação sai da regra, não daqui. */
  function magaluFreteSkuLer() { try { return readJson(path.join(CACHE_DIR, '_magalu_frete_sku.json'), {}); } catch (e) { return {}; } }
  /* venda: { dia, qtd, valor (da linha), numero (do pedido no Magalu) } — só do pedido de UM item: o de uma unidade de R$ 79 pra cima guarda em `un1` o valor cobrado, que diz a
     faixa de peso que a balança do Magalu deu pro produto (a média, não) */
  function magaluFreteSkuGravar(sku, freteReal, venda) {
    if (!sku || !(freteReal > 0)) return;
    try {
      const F2 = path.join(CACHE_DIR, '_magalu_frete_sku.json');
      const banco = readJson(F2, {});
      const cur = banco[sku] || { soma: 0, n: 0, media: 0 };
      cur.soma = Math.round((cur.soma + freteReal) * 100) / 100; cur.n += 1;
      cur.media = Math.round((cur.soma / cur.n) * 100) / 100;
      cur.ultimo = freteReal; cur.em = new Date().toISOString();
      if (venda && venda.qtd === 1 && venda.valor >= 79 && venda.dia && !(cur.un1 && cur.un1.dia > venda.dia)) {
        const entrega = REGRA.entregaDe(deps.empresa, venda.numero);   /* 26/12: o do Full é 25% da tabela — sem dizer a entrega, a faixa sairia errada */
        cur.un1 = Object.assign({ valor: freteReal, dia: String(venda.dia).slice(0, 10), preco: venda.valor }, entrega ? { entrega } : {});
      }
      banco[sku] = cur; writeJson(F2, banco);
    } catch (e) {}
  }
  /* 24/12/2026 — O BANCO APRENDIDO DO CAMPO ERRADO. Até hoje o "frete real" gravado aqui era o `SHIPPING_COST` do
     financeiro: o frete do COMPRADOR (R$ 239,90), não a coparticipação da loja (R$ 145,90 — `SHIPPING_SHARE`). Toda
     média do banco nasceu disso. Na 1ª rodada depois do conserto o banco velho é posto de lado (guardado em
     `_magalu_frete_sku.antes-do-share.json`, não apagado) e recomeça vazio, aprendendo só da coparticipação.
     A marca `_magalu_frete_sku.origem.json` diz que já foi feito.
     Devolve 'feito' (saneou agora), 'ja' (já estava) ou 'falhou'. (Codex, #1741) O `writeJson` de produção devolve
     `false` em vez de lançar: cada gravação é conferida e a seguinte só acontece se a anterior deu certo — sem a
     cópia guardada o banco não é esvaziado, e sem o banco esvaziado a marca NÃO é gravada (senão o velho ficaria
     pra sempre, misturado ao novo). Quem chama não aprende no banco enquanto der 'falhou'. */
  /* (Codex, #1741 r2) O `readJson` de produção devolve o padrão tanto pro arquivo que NÃO EXISTE quanto pro que existe e
     não pôde ser lido (disco, JSON quebrado). Aqui a diferença decide: ausente segue; ilegível é 'falhou' ANTES de mexer
     em qualquer arquivo — senão o banco ilegível seria esvaziado sem cópia, e a marca ilegível faria sanear de novo por
     cima da cópia guardada. → { ausente } | { ilegivel } | { valor } */
  const _AUSENTE = {};
  function _lerOuDizer(arquivo) {
    const v = readJson(arquivo, _AUSENTE);
    if (v !== _AUSENTE) return { valor: v };
    return existeArquivo(arquivo) ? { ilegivel: true } : { ausente: true };
  }
  function magaluFreteSkuSanear() {
    try {
      const MARCA = path.join(CACHE_DIR, '_magalu_frete_sku.origem.json');
      const F2 = path.join(CACHE_DIR, '_magalu_frete_sku.json');
      const COPIA = path.join(CACHE_DIR, '_magalu_frete_sku.antes-do-share.json');
      const marca = _lerOuDizer(MARCA);
      if (marca.ilegivel) return 'falhou';
      if (marca.valor && marca.valor.origem === 'SHIPPING_SHARE') return 'ja';
      const velho = _lerOuDizer(F2);
      if (velho.ilegivel) return 'falhou';
      const copia = _lerOuDizer(COPIA);
      if (copia.ilegivel) return 'falhou';
      const temVelho = !!(velho.valor && typeof velho.valor === 'object' && Object.keys(velho.valor).length);
      /* a cópia é do banco de ANTES do conserto: a que já existe nunca é regravada (uma 2ª passada a trocaria pelo banco novo) */
      if (temVelho && copia.ausente) {
        if (writeJson(COPIA, velho.valor) === false) return 'falhou';
      }
      /* já há cópia e o banco é DIFERENTE dela: o saneamento já tinha passado (enquanto ele falha ninguém aprende no banco,
         então o velho não muda) e só a marca se perdeu — o banco de agora é o novo: fica, e a marca volta */
      const bancoJaEhONovo = temVelho && !copia.ausente && JSON.stringify(copia.valor) !== JSON.stringify(velho.valor);
      if (!bancoJaEhONovo && writeJson(F2, {}) === false) return 'falhou';
      if (writeJson(MARCA, { origem: 'SHIPPING_SHARE', em: new Date().toISOString() }) === false) return 'falhou';
      return 'feito';
    } catch (e) { return 'falhou'; }
  }
  // cache das dimensões por SKU (evita re-consultar o Bling toda rodada)
  const _dimCache = {};
  async function magaluDimSku(sku, signal) {
    if (!sku) return null;
    if (_dimCache[sku] !== undefined) return _dimCache[sku];
    try {
      /* Acerto (Codex #226 final): em catálogo com duplicata, o data[0] cru podia ser cadastro
         EXCLUÍDO/inativo — e a dimensão errada ficava 14 dias no cache aplicando a faixa errada em
         todas as rotas. O resolverProdutoPorSku aplica as regras da casa (ativo > reserva, variantes
         de caixa, inconclusivo quando uma busca falha). Inconclusivo = transitório (nada persiste);
         não achado/todos excluídos = miss com TTL. */
      const rr = await resolverProdutoPorSku(sku, async (p) => {
        const r = await blingGet(p, undefined, signal);
        /* Codex #228 r2: 400/404/422 da BUSCA é resposta DEFINITIVA (SKU inválido/inexistente) —
           vira página vazia pro resolver (→ produto null → miss com TTL), não falha transitória. */
        if (r && !r.ok && (r.status === 404 || r.status === 400 || r.status === 422)) return { ok: true, data: { data: [] } };
        return r;
      }, 50);   // Codex #228 r2: limite 50 num request só — ativo atrás de 10+ duplicatas aparece sem paginar; >50 cadastros do MESMO código é patológico e segue transitório (inconclusivo sem ativo)
      /* Codex #228: ATIVO achado é conclusivo mesmo com página cheia (o resolver marca inconclusivo
         junto) — só rejeita inconclusivo SEM ativo (a variante que falhou pode ser a do cadastro). */
      if (rr && rr.inconclusivo && !rr.ativo) return { erro: true };
      const p0 = rr && rr.produto;
      if (!p0 || !p0.id) { _dimCache[sku] = null; return null; }
      const rd = await blingGet('/produtos/' + p0.id, undefined, signal);
      if (!rd || !rd.ok) {
        const st2 = rd && rd.status;
        if (st2 === 404 || st2 === 400 || st2 === 422) { _dimCache[sku] = null; return null; }   // Codex #226 r2: definitivo = miss com TTL
        return { erro: true };
      }
      const prod = (rd.data && rd.data.data) || null;
      const out = prod ? { dim: prod.dimensoes, peso: prod.pesoBruto } : null;
      _dimCache[sku] = out; return out;
    } catch (e) { return { erro: true }; }
  }
  /* o frete PREVISTO de um pedido da venda do dia: a regra do Magalu com o preço da venda (./magalu-frete-pacote); o Bling só é consultado quando
     falta a medida de um item de R$ 79 pra cima. Sem regra possível, a maior média do banco; sem nada, null. */
  let _nivel = null, _nivelEm = 0;
  const nivelDaLoja = () => { if (!_nivel || Date.now() - _nivelEm > 300000) { _nivel = REGRA.nivelDaLoja({ empresa: deps.empresa, CACHE_DIR, readJson, registros: deps.registrosMagalu }); _nivelEm = Date.now(); } return _nivel; };
  async function magaluFreteProvisorio(v) {
    const itens = (v.it || []).map((x) => ({ sku: String((x && x.sku) || '').trim(), qtd: Number(x && x.qtd), valor: Number(x && x.vt) })).filter((x) => x.sku || x.valor > 0);
    if (!itens.length) return null;
    const banco = magaluFreteSkuLer(), medidas = {};
    const o = { dia: String(v.data || '').slice(0, 10), itens, entrega: REGRA.entregaDe(deps.empresa, v.numero_loja), bancoDe: (s) => banco[s] || null, medidaDe: (s) => medidas[s] || null, nivelDoDia: (d) => nivelDaLoja().nivelDoDia(d) };
    const r = REGRA.previstoPelaRegra(o);
    if (r.ok) return r.valor;
    for (const sku of r.sem_medida) {
      const d = await magaluDimSku(sku);
      if (d && d.erro) break;   // Codex #228 r2: falha TRANSITÓRIA do Bling (429/5xx/rede) atinge tudo — parar em vez de re-tentar item a item e pendurar o sync inteiro na indisponibilidade
      medidas[sku] = d;
    }
    const f = REGRA.mediaSeNaoDer(o);
    return f ? f.valor : null;
  }
  /* Codex #228 (pós-merge): o cache v1 foi populado HOJE pelo data[0] cru — podia carregar dimensão
     de cadastro EXCLUÍDO por 14 dias mesmo com o resolver novo no ar. Bump pra v2 = cache antigo
     ignorado; o novo se popula já pelas regras do resolverProdutoPorSku (ativo > reserva). */
  const _MAGALU_DIM_DISCO = path.join(CACHE_DIR, '_magalu_dim_sku_v2.json');

  // ─── a MEDIDA de um SKU pro completar do histórico (26/08) ─────────────────
  // O previsto da leitura do /historico-longo precisa do peso e das medidas do cadastro quando o item é de R$ 79 pra cima. As dimensões têm cache em
  // DISCO: a 1ª leitura consulta o Bling e grava; as próximas saem do disco — o historico-longo não pode pendurar em 2 GETs do Bling por SKU toda vez.
  // `orc` é o orçamento da requisição ({ bling, max }): estourou o teto, devolve o marcador e o SKU fica pra próxima leitura (o dado entra sozinho,
  // sem segurar a resposta). → { dim, peso } | null (sem medida no cadastro) | '__orcamento__' | '__transitorio__'
  function _dimUsavel(e) {   // Codex #225 r5: dimensão só é "sucesso" se a tabela consegue usá-la
    const dm = e && e.dim;
    return !!(dm && Number(dm.largura) > 0 && Number(dm.altura) > 0 && Number(dm.profundidade) > 0);
  }
  async function magaluMedidaSku(sku, orc) {
    const s = String(sku || '').trim();
    if (!s) return null;
    /* Codex #225 r5: o `orc` (o estado da requisição) carrega a leitura do disco: 1× por requisição, atualizada quando o próprio wrapper grava. */
    const AGORA = Date.now();
    const TTL_DIM = 14 * 24 * 3600 * 1000;    // Codex #225: dimensão corrigida no Bling tem que chegar — o cache vence em 14 dias e re-consulta
    const TTL_MISS = 3 * 24 * 3600 * 1000;    // Codex #225: MISS persistido (produto sem dimensão/não achado) — re-tenta em 3 dias e, até lá, NÃO gasta orçamento
    let d = null;
    try {
      let dd;
      if (orc && orc._disco) dd = orc._disco;
      else { dd = readJson(_MAGALU_DIM_DISCO, {}); if (orc) orc._disco = dd; }
      let e0 = dd && dd[s];
      /* Codex #226: caixa diferente (PM1 gravado × pm1 na linha) não pode gastar outra consulta —
         índice UPPER→chave montado 1× por requisição (no orc); sem orc, varredura simples. */
      if (!e0 && dd) {
        if (orc) {
          if (!orc._discoIdx) { orc._discoIdx = {}; for (const kD of Object.keys(dd)) { const kU = kD.toUpperCase(); if (orc._discoIdx[kU] === undefined) orc._discoIdx[kU] = kD; } }
          const kR = orc._discoIdx[s.toUpperCase()];
          if (kR !== undefined && dd[kR]) e0 = dd[kR];
        } else {
          const kR = Object.keys(dd).find(kD => kD.toUpperCase() === s.toUpperCase());
          if (kR) e0 = dd[kR];
        }
      }
      if (e0) {
        const idade = AGORA - (Date.parse(e0.em || 0) || 0);
        if (_dimUsavel(e0) && idade < TTL_DIM) d = e0;   // Codex r5: entrada antiga com dimensão zerada NÃO é sucesso — cai pra re-consulta/miss
        else if (e0.miss && idade < TTL_MISS) return null;   // miss fresco: corta antes do orçamento e do Bling
      }
    } catch (e) {}
    if (!d) {
      /* Codex #225 r4: o DISCO já foi olhado ACIMA — o orçamento só decide a ida ao BLING. Cortes
         devolvem MARCADOR (não null): o chamador conta como pendente, não memoiza e não cacheia o
         agregado — null de verdade fica só pro miss (produto sem dimensão). */
      if (orc && orc.ate == null) orc.ate = Date.now() + 6000;   // Codex #226 r2: o prazo nasce AQUI, na 1ª ida REAL ao Bling — candidatos servidos pelo cache não gastam relógio
      if (orc && orc.ate != null && Date.now() > orc.ate) return '__orcamento__';   // prazo TOTAL — Bling lento não pendura o dashboard
      if (orc && orc.max != null && orc.bling >= orc.max) return '__orcamento__';   // teto de consultas da requisição
      if (orc) orc.bling++;
      delete _dimCache[s];   // Codex #225 r2: o cache de MEMÓRIA não expira — sem isto, o TTL do disco re-gravava o dado velho (ou o null) pra sempre em processo longevo
      /* prazo PRÓPRIO da consulta + CANCELAMENTO REAL (Codex r4): o abort mata o fetch junto com o
         prazo — sem ele, cada leitura acumulava conexões vivas com o Bling atrás do race. */
      const _ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      let _tt = null;
      /* Codex #226 r4: o prazo da consulta respeita o RESTANTE do prazo compartilhado - consulta que
         comeca a 300ms do orc.ate nao ganha 4s inteiros (3 lentas seguidas seguravam a rota ~10s). */
      /* 27/12: 4 s é o prazo da TELA. A rotina de fundo tem 1 consulta ao Bling a cada 2 s e o produto gasta duas ou três: ela diz o dela (`por_consulta_ms`) */
      const _maxMs = (orc && orc.por_consulta_ms) || 4000;
      const _resta = (orc && orc.ate != null) ? Math.max(200, orc.ate - Date.now()) : _maxMs;
      const _prazoMs = Math.min(_maxMs, _resta);
      const prazo = new Promise(res => { _tt = setTimeout(() => { try { if (_ac) _ac.abort(); } catch (e2) {} res('__prazo__'); }, _prazoMs); });
      d = await Promise.race([magaluDimSku(s, _ac ? _ac.signal : undefined), prazo]);
      if (_tt) clearTimeout(_tt);
      if (d === '__prazo__' || (d && d.erro)) return '__transitorio__';   // Codex r2/r4: timeout e falha de API/transporte não viram miss nem congelam agregado — re-tenta na próxima leitura
      try {
        const dd = readJson(_MAGALU_DIM_DISCO, {});
        /* Codex #226: gravar na chave que JÁ existe com outra caixa — senão PM1 e pm1 viram duas
           entradas e a leitura fica ambígua. */
        const kEx = (dd[s] !== undefined) ? s : Object.keys(dd).find(kD => kD.toUpperCase() === s.toUpperCase());
        const kGr = kEx || s;
        /* Codex r5: dimensão INUTILIZÁVEL (objeto existe, medidas zeradas/faltando) grava como MISS
           (3 dias) e não como sucesso (14) — corrigir o cadastro no Bling volta a valer rápido. */
        if (_dimUsavel(d)) dd[kGr] = { dim: d.dim, peso: d.peso, em: new Date().toISOString() };
        else dd[kGr] = { miss: true, em: new Date().toISOString() };   // não achado, sem dimensão ou dimensão zerada: miss com TTL
        writeJson(_MAGALU_DIM_DISCO, dd);
        if (orc) { orc._disco = dd; orc._discoIdx = null; }   // a leitura cacheada acompanha; o índice de caixa regenera
      } catch (e) {}
    }
    return d && _dimUsavel(d) ? d : null;
  }


  return { magaluFreteSkuLer, magaluFreteSkuGravar, magaluFreteSkuSanear, magaluDimSku, magaluMedidaSku, magaluFreteProvisorio };
}

module.exports = { criar };
