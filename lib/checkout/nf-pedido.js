'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   NOTAS FISCAIS DO PEDIDO — peça única (25/10/2026). Era o `nf.js` de cada empresa (girassol-backup-offline,
   amb-checkout-offline e good-checkout-offline): 344 linhas IDÊNTICAS nas três, a menos do rótulo do emitente
   (GIRABKP/AMBBKP/GOODBKP). Buscar a NF do pedido, baixar DANFE/XML, ler o XML e montar o DANFE simplificado.
   criarNfDaEmpresa(base, { rotulo, emitenteFallback }) — `base` é o módulo base DA empresa (token do Bling, pastas,
   situações); o emitente de reserva é o arquivo próprio de cada empresa (impresso na DANFE: nunca compartilhado).
   ───────────────────────────────────────────────────────────────────────────── */

/* o id da nota que o DETALHE do pedido diz ser a dele (o Bling manda notaFiscal como { id } ou direto o id) — 0: não diz nenhuma */
function idDaNotaNoDetalhe(det) {
  const raw = det ? (det.notaFiscal != null ? det.notaFiscal : det.nfe) : null;
  const n = Number((raw && typeof raw === 'object') ? raw.id : raw);
  return n > 0 ? n : 0;
}

function criarNfDaEmpresa(base, o) {
  if (!base || !o || !o.rotulo) throw new Error('lib/checkout/nf-pedido: falta o base da empresa ou o rótulo');
  const { fs, path, fetch, garantirToken, QZ_CERT, QZ_PRIVKEY, VERSAO, BLING_BASE,
    CACHE_DIR, SIT_ATENDIDO, SIT_VERIFICADO, SYNC_ON, JANELA_DIAS, PAUSA_MS, RETENCAO_DIAS, ETIQ_FORMATO, CRON_EXPR,
    MANIFEST_FILE, SKU_EAN_FILE, CONFERIDOS_FILE, RESERVAS_FILE, RESERVA_TTL_MS, KIT_CACHE_FILE, LOC_FILE, LOC_LOG_FILE,
    EAN_INDEX_FILE, ARQUIVO_DIR, ARQUIVO_DIAS, SMTP_HOST, SMTP_PORT, EMAIL_USER, EMAIL_PASS, EMAIL_DEST, SCHEMA, LOJA_MKT, MKT_NOME,
    sleep, ensureDir, readJson, writeJson, dataISO, json, html, manifest, salvarManifest, skuEanCache, locCache, salvarLoc,
    salvarSkuEan, lerIndiceEan, lerReservas, lerOperadores, lerAdmins, ehAdmin, blingGet, blingWrite, moverSituacao } = base;


  /* dados do emitente ficam em arquivo PRÓPRIO de cada empresa: eles são impressos na DANFE,
     e manter isso dentro do código compartilhado foi o que permitiu a AMB e a GOOD carregarem
     o CNPJ da Girassol sem ninguém notar (a linha vivia na lista de exceções do espelho). */
  const EMITENTE_FALLBACK = o.emitenteFallback;   /* o arquivo PRÓPRIO de cada empresa (emitente-fallback.js da pasta dela) */
  /* 15/09 — o sistema aprende o emitente sozinho: toda NF-e autorizada traz o bloco <emit> no
     XML, que o parseXmlNF já lê. Numa empresa NOVA isso significa ninguém digitar razão, CNPJ,
     IE e endereço — basta a primeira nota sair. O declarado sempre ganha do descoberto. */
  const _emitAuto = require('./emitente-descobrir').criar({
    rotulo: o.rotulo,
    /* o `base` aqui é desestruturado, não existe como objeto — o lint pegou a suposição.
       CACHE_DIR já vem da desestruturação acima, e é por EMPRESA: o '..' que existiu aqui
       subia pra FORA do diretório da empresa (/data/cache-offline/emitente-descoberto.json,
       compartilhado pelas três) — Codex #445 pegou, era o mesmo erro do CNPJ da Girassol
       de novo, só que num arquivo diferente. */
    arquivo: require('path').join(CACHE_DIR, 'emitente-descoberto.json'),
  });

  function parseNF(nf) {
    if (!nf) return null;
    return {
      id: nf.id || null,
      numero: nf.numero || null,
      chave: nf.chaveAcesso || nf.chave || null,
      situacao: (nf.situacao && (nf.situacao.id || nf.situacao)) || null,
      dataEmissao: nf.dataEmissao || null   // b10: hora OFICIAL da NF — antes era descartada aqui e o card 🕓 do painel nunca recebia o dado
      ,serie: (nf.serie != null ? String(nf.serie) : null)   // 24/08: série 1 = emissão nossa da matriz (ver filtro Full)
    };
  }

  /* PALPITE por número interno — pode ser a nota de outro pedido. Só o diagnóstico usa (24/12/2026) */
  async function acharNFporRange(pedidoId) {
    const pid = Number(pedidoId);
    if (!pid) return null;
    const teto = pid + 2000;
    let melhor = null;
    for (let pagina = 1; pagina <= 12; pagina++) {
      const { ok, data } = await blingGet(`/nfe?limite=100&pagina=${pagina}`);
      const lista = (data && data.data) || [];
      if (!ok || lista.length === 0) break;
      let menorIdPagina = Infinity;
      for (const nf of lista) {
        const nid = Number(nf.id) || 0;
        if (nid && nid < menorIdPagina) menorIdPagina = nid;
        if (nid >= pid && nid <= teto && (!melhor || nid < Number(melhor.id))) melhor = nf;
      }
      if (menorIdPagina < pid) break; // já passou abaixo do pedido → não acha mais
      await sleep(PAUSA_MS);
    }
    return parseNF(melhor);
  }

  /* ═══ SÉRIE DA NF DO PEDIDO — só para o filtro Full (24/08) ═════════════════════════════
     Deliberadamente SEPARADA do nfDoPedido, por dois motivos que o Codex apontou no #193:

     1) nfDoPedido caía, no último passo (até 24/12/2026), num palpite por FAIXA DE ID (acharNFporRange): pegava
        qualquer NF cujo id esteja entre o id do pedido e id+2000. Serve pra achar DANFE, mas
        aqui decidiria se um pedido é Full ou não — e casar com a NF de OUTRO pedido, série 1,
        exporia um Full de verdade à fila do estoquista. Aqui só vale NF POSITIVAMENTE
        VINCULADA ao pedido.

     2) /pedidos/vendas/{id}/nfe às vezes devolve um RESUMO sem o campo `serie` (o mesmo
        endpoint já omite dataEmissao, e o repo já contorna isso buscando /nfe/{id}). Sem
        hidratar, a série viria null, o clone seria tratado como Full e movido — anulando a
        proteção em silêncio.

     Devolve { numero, serie } ou null. null = não sei, e quem chama mantém o conservador. */
  async function serieDaNFdoPedido(id, signal) {   // signal opcional: sem prazo, um Bling mudo pendura o await pra sempre
    /* ⚠️ UMA REGRA SÓ PRA TODA A FUNÇÃO (reescrita em 25/08, 3ª rodada do Codex #199).
       Três vezes seguidas o mesmo defeito apareceu em pontos diferentes: uma chamada ao Bling
       falhava e o resultado era reportado como "sem NF". Eu vinha corrigindo o ponto apontado
       em vez de tratar a função inteira — então reescrevi com UMA regra que vale pra todas as
       chamadas: TODO acesso ao Bling passa por `pedir()`, e QUALQUER falha dele marca `falhou`.
       Não existe mais caminho onde uma consulta que não foi vira "não tem nota".

       Por que isso importa: "sem NF" faz o relógio de 6h do filtro Full correr; ao vencer, o
       pedido é MOVIDO. Se a nota existisse e fosse série 1 (clone de reposição em garantia),
       ela seria movida sem ninguém nunca ter lido a série — o estrago que a trava existe pra
       impedir.

       Devolve: { serie } · { semNF:true } (o Bling RESPONDEU e não há nota) · { falhou:true } */
    let falhou = false;                                  // alguma chamada não foi?
    let nfVinculada = false;                             // o Bling CONFIRMOU que existe uma NF ligada ao pedido?
    let respondeu = false;                               // alguma chamada respondeu?
    let leuNotaSemSerie = false;                         // li a NOTA (o Bling respondeu com ela) e a série não veio no corpo
    const pedir = async (url) => {
      try {
        const r = await blingGet(url, 3, signal);
        /* 26/08 (14 Full acampados em ATENDIDO, log "14 falhada(s), sem contar tempo" todo
           ciclo com o Bling saudável): 404 aqui NÃO é falha — é o Bling RESPONDENDO que o
           recurso não existe. É o caso NORMAL do Full espelhado: o pedido nunca tem NF
           emitida dele (a NF vem do marketplace via XML), então /pedidos/vendas/{id}/nfe
           devolve 404 e a resposta certa é "respondeu, sem dado" → {semNF} → o relógio de
           6h confirmadas corre e o pedido MOVE ao vencer. Tratar como falha parava o
           relógio pra sempre = acampamento eterno. Terceira aparição do mesmo padrão hoje
           (#211/#212: 404 é resposta). A trava do clone série 1 segue intacta: ela mora na
           leitura da série, não aqui. */
        if (r && Number(r.status) === 404) { respondeu = true; return null; }
        if (!r || r.ok === false) { falhou = true; return null; }
        respondeu = true;
        return (r.data && r.data.data) || null;
      } catch (e) { falhou = true; return null; }
    };
    const serieDe = (nf) => (nf && nf.serie != null && String(nf.serie) !== '')
      ? { numero: nf.numero || null, serie: String(nf.serie),
          situacao: (nf.situacao && (nf.situacao.id || nf.situacao)) || null,
          nfId: (nf.id != null ? String(nf.id) : null) } : null;   /* 25/08: situação junto (autorizada=2 na prática da casa, ver nfFluxos.js) — a sonda usa pra não listar NF cancelada como clone vivo */

    // 1) NF vinculada direto ao pedido
    let nf = await pedir(`/pedidos/vendas/${id}/nfe`);
    if (Array.isArray(nf)) nf = nf[0];
    let achou = serieDe(nf);
    if (achou) return achou;
    if (nf && Number(nf.id) > 0) {                       // veio resumo sem série → busca o detalhe
      nfVinculada = true;
      await sleep(PAUSA_MS);
      const detNf = await pedir(`/nfe/${nf.id}`);
      achou = serieDe(detNf);
      if (achou) return achou;
      if (detNf) leuNotaSemSerie = true;                 // a nota veio inteira e mesmo assim sem série
    }

    // 2) pelo detalhe do pedido (notaFiscal.id)
    if (!achou) {
      await sleep(PAUSA_MS);
      const det = await pedir(`/pedidos/vendas/${id}`);
      const raw = det ? (det.notaFiscal != null ? det.notaFiscal : det.nfe) : null;
      const nfId = (raw && typeof raw === 'object') ? raw.id : raw;
      if (Number(nfId) > 0) {
        nfVinculada = true;
        await sleep(PAUSA_MS);
        const detNf2 = await pedir(`/nfe/${nfId}`);
        achou = serieDe(detNf2);
        if (achou) return achou;
        if (detNf2) leuNotaSemSerie = true;              // idem: nota lida, série ausente do corpo
      }
    }

    /* Só posso afirmar "não tem nota" se NENHUMA chamada falhou. Basta uma ter falhado pra
       virar `falhou` — na dúvida o relógio não corre e a gente tenta de novo no próximo ciclo. */
    /* Codex #206: a nota LIDA vence falha alheia. Se `/nfe/{id}` respondeu com a nota (sem
       série no corpo) mas uma chamada REDUNDANTE depois falhou (429), `falhou` mascararia a
       confirmação e o relógio das 6h não andaria — no ambiente rate-limitado que este ajuste
       mira, isso seria o "para sempre" de volta. A leitura confirmada decide primeiro. */
    if (leuNotaSemSerie) return { nfSemSerie: true };
    if (falhou) return { falhou: true };
    /* ⚠️ Codex #199 (P1): se o Bling CONFIRMOU que existe NF vinculada mas a série não veio
       em nenhuma leitura, isso NÃO é "sem nota" — é "não consegui ler a série de uma nota que
       existe". Devolver semNF aqui deixaria o relógio das 6h correr e o pedido ser movido sem
       a série NUNCA ter sido lida: se fosse um clone série 1, é o incidente de 24/08 voltando
       por outra porta. Falha = não conta tempo, tenta de novo. */
    /* 26/08 (7 Full Shopee/Magalu acampados): vinculada mas a nota NUNCA foi lida = falha
       transitória, tenta de novo sem contar tempo — o caso estrutural (nota lida sem série,
       típico de XML importado pela extensão) já retornou { nfSemSerie } lá em cima e conta
       no relógio de 6h confirmadas. Nota ilegível não é clone: clone é emitido pelo Bling ao
       salvar e nasce com série 1 legível desde o primeiro minuto. */
    if (nfVinculada) return { falhou: true };
    return respondeu ? { semNF: true } : { falhou: true };
  }

  /* 24/12/2026 — SÓ A NOTA LIGADA AO PEDIDO. O caso: uma venda Flex da Girassol (outubro) foi separada e despachada SEM nota. Quando o
     Bling não tinha nota ligada, esta busca caía num PALPITE (acharNFporRange: a nota de número interno mais próximo do pedido), que
     pode ser a de OUTRO cliente — o card ganhava "🧾 ✓" e a DANFE do outro. O dono: "se não tem nf, nunca deveria ter chegado ao
     checkout". O palpite saiu daqui: nota que o Bling não liga ao pedido não é a nota do pedido.
     nfVinculadaAoPedido → { nf } · { semNF:true } (o Bling RESPONDEU tudo e não há nota) · { falhou:true } (não deu pra saber) */
  async function nfVinculadaAoPedido(id) {
    let falhou = false;
    const pedir = async (url) => {
      try {
        const r = await blingGet(url);
        if (r && Number(r.status) === 404) return { d: null, nao_existe: true };
        if (!r || r.ok === false || !r.data) { falhou = true; return null; }
        return { d: r.data.data };
      } catch (e) { falhou = true; return null; }
    };
    const direta = (nf) => { const p = parseNF(nf); p._criterio = 'direto'; return { nf: p }; };   /* 17/10: vínculo DIRETO do Bling (Codex #707) */
    // 1) o endpoint direto (barato)
    const r1 = await pedir(`/pedidos/vendas/${id}/nfe`);
    const nf1 = r1 && (Array.isArray(r1.d) ? r1.d[0] : r1.d);
    if (nf1 && Number(nf1.id) > 0) return direta(nf1);
    // 2) o vínculo no detalhe do pedido (Bling v3: det.notaFiscal = { id } quando há NF vinculada)
    await sleep(PAUSA_MS);
    const r2 = await pedir(`/pedidos/vendas/${id}`);
    if (!r2 || !r2.d || String(r2.d.id) !== String(id)) return { falhou: true };   /* sem ESTE pedido na mão não dá pra afirmar nada */
    const nfId = idDaNotaNoDetalhe(r2.d);
    if (nfId) {
      await sleep(PAUSA_MS);
      const r3 = await pedir(`/nfe/${nfId}`);
      return (r3 && r3.d) ? direta(r3.d) : { falhou: true };   /* a nota existe e não deu pra ler: não é "sem nota" */
    }
    return falhou ? { falhou: true } : { semNF: true };
  }

  async function nfDoPedido(id) { return (await nfVinculadaAoPedido(id)).nf || null; }

  async function carregarNFs(idMinimo) {
    const nfs = [];
    for (let pagina = 1; pagina <= 40; pagina++) {
      const { ok, data } = await blingGet(`/nfe?limite=100&pagina=${pagina}`);
      const lista = (data && data.data) || [];
      if (!ok || lista.length === 0) break;
      let menor = Infinity;
      for (const nf of lista) {
        const nid = Number(nf.id) || 0;
        nfs.push(nf);
        if (nid && nid < menor) menor = nid;
      }
      if (menor < idMinimo) break; // já cobriu o lote
      await sleep(PAUSA_MS);
    }
    return nfs;
  }

  function acharNFnaLista(pedidoId, nfs, opts) {
    const pid = Number(pedidoId);
    if (!pid) return null;
    const o = opts || {};
    const nLoja = (o.numeroLoja != null && String(o.numeroLoja).trim()) ? String(o.numeroLoja).trim() : '';
    // 1) vínculo EXATO pelo nº do pedido na loja (quando a listagem /nfe traz numeroPedidoLoja) — sem heurística
    if (nLoja) {
      const exato = (nfs || []).find(nf => nf && nf.numeroPedidoLoja != null && String(nf.numeroPedidoLoja).trim() === nLoja);
      if (exato) { const p = parseNF(exato); if (p) p._criterio = 'exato'; return p; }
    }
    // 2) faixa de id (heurística) COM EXCLUSIVIDADE: uma NF nunca casa com dois pedidos.
    //    Bug real corrigido: comprador com 3 pedidos quase juntos fazia os 3 casarem com a MESMA NF (a menor da faixa)
    //    → 3 etiquetas com a mesma DANFE embaixo. Agora cada NF só casa uma vez; disputa → vínculo direto.
    const teto = pid + 2000;
    let melhor = null, houveConflito = false;
    for (const nf of (nfs || [])) {
      const nid = Number(nf.id) || 0;
      if (!(nid >= pid && nid <= teto)) continue;
      if (o.usadasIds && o.usadasIds.has(nid)) { houveConflito = true; continue; }          // já casada com outro pedido NESTE lote
      const dono = (o.donoPorNumero && nf.numero != null) ? o.donoPorNumero[String(nf.numero)] : null;
      if (dono && String(dono) !== String(pedidoId)) { houveConflito = true; continue; }    // já pertence a outro pedido no manifest
      if (!melhor || nid < Number(melhor.id)) melhor = nf;
    }
    if (!melhor) return houveConflito ? { _ambigua: true } : null;   // ambíguo → quem chamou cai pro vínculo direto (nfDoPedido)
    const p = parseNF(melhor); if (p) p._criterio = 'faixa';
    return p;
  }

  async function baixarDanfe(nfId) {
    if (!nfId) return null;
    try {
      const det = await blingGet(`/nfe/${nfId}`);
      const nf = det.data && det.data.data;
      const link = nf && nf.linkPDF;
      if (!link) return null;
      const resp = await fetch(link, { redirect: 'follow' });
      if (!resp.ok) return null;
      const buf = Buffer.from(await resp.arrayBuffer());
      if (buf.slice(0, 4).toString('latin1') !== '%PDF') return null; // não veio PDF (bloqueio?)
      return buf;
    } catch (e) { return null; }
  }

  function _xmlTag(xml, tag) { const m = xml && xml.match(new RegExp('<' + tag + '>([\\s\\S]*?)<\\/' + tag + '>')); return m ? m[1].trim() : ''; }

  function _centavosDoXml(v) { return /^\d{1,11}(\.\d{1,2})?$/.test(v) ? Math.round(Number(v) * 100) : undefined; }

  function _xmlBloco(xml, tag) { const m = xml && xml.match(new RegExp('<' + tag + '[\\s>][\\s\\S]*?<\\/' + tag + '>')); return m ? m[0] : ''; }

  function _ender(bloco) {
    const lgr = _xmlTag(bloco, 'xLgr'), nro = _xmlTag(bloco, 'nro'), cpl = _xmlTag(bloco, 'xCpl');
    const bai = _xmlTag(bloco, 'xBairro'), mun = _xmlTag(bloco, 'xMun'), uf = _xmlTag(bloco, 'UF'), cep = _xmlTag(bloco, 'CEP');
    return [lgr, nro, cpl, bai, (mun ? mun + (uf ? ' - ' + uf : '') : uf), (cep ? 'CEP ' + cep : '')].filter(Boolean).join(', ');
  }

  function parseXmlNF(xml) {
    if (!xml) return {};
    const emit = _xmlBloco(xml, 'emit'), dest = _xmlBloco(xml, 'dest'), prot = _xmlBloco(xml, 'infProt');
    const cpl = _xmlTag(xml, 'infCpl');
    const trib = (cpl.match(/Val(?:or)?\s*[Aa]prox[\s\S]*?IBPT\.?/i) || cpl.match(/[Tt]ribut[\s\S]*?IBPT\.?/i) || [])[0] || '';
    return {
      emit: { razao: _xmlTag(emit, 'xNome'), cnpj: _xmlTag(emit, 'CNPJ') || _xmlTag(emit, 'CPF'), ie: _xmlTag(emit, 'IE'), endereco: _ender(_xmlBloco(emit, 'enderEmit')) },
      crt: _xmlTag(emit, 'CRT') || undefined,   /* 01/01/2027: o regime de quem emitiu (1 e 2 = Simples, 3 = normal) — lib/nf-regime-vigia */
      /* 02/01/2027 — o IPI da nota, em centavos: no Lucro Presumido ele é de cada produto (NCM, origem, exceção), e o kit sai na nota aberto nos produtos dele — só a nota sabe.
         É o total dela (ICMSTot › vIPI). Sem o XML, sem o total ou com um valor que não é dinheiro: não se sabe (undefined), nunca zero. Nota sem IPI traz 0.00, e isso É zero. */
      ipi: _centavosDoXml(_xmlTag(_xmlBloco(xml, 'ICMSTot'), 'vIPI')),
      destEndereco: _ender(_xmlBloco(dest, 'enderDest')),
      destUF: _xmlTag(_xmlBloco(dest, 'enderDest'), 'UF') || null,
      destMun: _xmlTag(_xmlBloco(dest, 'enderDest'), 'xMun') || null,
      protocolo: _xmlTag(prot, 'nProt'),
      dataProtocolo: _xmlTag(prot, 'dhRecbto'),
      tributos: trib.replace(/\s+/g, ' ').trim()
    };
  }

  async function baixarXmlNF(nf) {
    let url = nf && nf.xml;
    if (url && typeof url === 'object') url = url.link || url.url || url.href || '';
    if (!url) return '';
    try { const r = await fetch(url, { redirect: 'follow' }); if (!r.ok) return ''; return await r.text(); }
    catch (e) { return ''; }
  }

  async function dadosNFSimp(nfId, numeroPedido) {
    const det = await blingGet(`/nfe/${nfId}`);
    const nf = det.data && det.data.data;
    if (!nf) return null;
    const xml = await baixarXmlNF(nf);
    const x = parseXmlNF(xml);
    const itens = (nf.itens || []).map(it => {
      const qtd = Number(it.quantidade || it.qtd || 1);
      const vUnit = Number(it.valor || it.valorUnitario || it.valorUnit || 0);
      const fm = (n) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      return {
        codigo: it.codigo || (it.produto && it.produto.codigo) || '',
        descricao: it.descricao || (it.produto && it.produto.nome) || '',
        qtd, valorUnit: vUnit, valorTotal: vUnit * qtd,
        detalhe: fm(qtd) + ' UN X ' + fm(vUnit)
      };
    });
    const c = nf.contato || {};
    return {
      /* fallback ausente não pode virar bloco de OUTRA empresa: sai vazio e avisa. Vale nas
         três de propósito — o nf.js é espelhado, e regra que vale só numa empresa é a porta
         por onde a divergência volta. */
      /* toda NF que passa por aqui ensina: se o emitente veio no XML, ele é gravado e passa a
         servir de rede pra quando NÃO vier. Mas quem imprime é sempre o XML desta nota — depois
         da 1ª aprendizagem, aprender() devolve o que já estava gravado (pra não regravar à toa,
         ver emitente-descobrir.js), e usar esse retorno aqui prendia a DANFE nos dados antigos
         pra sempre, mesmo com um emitente atual e válido na mão (Codex #445). */
      emitente: (x.emit && x.emit.razao) ? (_emitAuto.aprender(x.emit), x.emit) : (_emitAuto.vigente(EMITENTE_FALLBACK) || (() => {
        console.warn('[nf] XML sem emitente, sem fallback declarado e nada aprendido ainda — a DANFE sai sem o bloco. Assim que UMA nota autorizada passar por aqui, o emitente é aprendido sozinho.');
        return { razao: '', cnpj: '', ie: '', endereco: '' };
      })()),
      chave: nf.chaveAcesso || nf.chave || '',
      protocolo: x.protocolo || '',
      dataProtocolo: x.dataProtocolo || '',
      tipo: (nf.tipo != null ? nf.tipo : 1),
      numero: nf.numero || '',
      crt: x.crt,   /* (sem o XML, não vem: a vigia do regime tenta de novo) */
      ipi: x.ipi,   /* (02/01/2027: centavos; undefined = não se sabe) */
      nf_situacao: Number(nf.situacao && typeof nf.situacao === 'object' ? (nf.situacao.id != null ? nf.situacao.id : nf.situacao.valor) : nf.situacao) || undefined,   /* na hora em que foi lida */
      serie: nf.serie || '1',
      dataEmissao: nf.dataEmissao || '',
      natureza: (nf.naturezaOperacao && typeof nf.naturezaOperacao === 'object')
        ? (nf.naturezaOperacao.descricao || nf.naturezaOperacao.nome || '')
        : (nf.naturezaOperacao || nf.natureza || ''),
      itens,
      qtdTotal: itens.length,
      consumidor: { doc: c.numeroDocumento || c.documento || '', nome: c.nome || '', endereco: x.destEndereco || '' },
      uf: x.destUF || null, municipio: x.destMun || null,
      numeroPedido: numeroPedido || '',
      numeroPedidoLoja: nf.numeroPedidoLoja || '',
      tributos: x.tributos || ''
    };
  }

  return {
  serieDaNFdoPedido, parseNF, acharNFporRange, nfDoPedido, nfVinculadaAoPedido, carregarNFs, acharNFnaLista, baixarDanfe, parseXmlNF, baixarXmlNF, dadosNFSimp };
}

module.exports = { criarNfDaEmpresa, idDaNotaNoDetalhe };
