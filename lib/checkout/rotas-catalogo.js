'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   ROTAS DE CATÁLOGO — busca de produto e indexação de EAN (15/09/2026).

   Primeira fatia do passo 4 da Fase 3, escolhida por MEDIÇÃO e por COESÃO: das 45
   rotas comuns aos três checkouts, 18 têm corpo idêntico, e estas três andam
   juntas — buscar produto usa o índice de EAN que as outras duas constroem e
   acompanham. Extrair rota solta de um grupo que se apoia seria a meia-porta que
   já aconteceu duas vezes hoje.

   O prefixo vem por parâmetro, como no `criar-modulo.js` do fiscal. Tudo o que é
   da empresa entra por injeção: cache do índice, cliente do Bling, leitura de
   admin. Nada aqui sabe de qual CNPJ se trata.

   Codex (P1): este handler NÃO valida sessão — buscar-produto e indexar-status
   saem sem checagem nenhuma, e indexar-catalogo só confere `ehAdmin(op)`. Por
   isso o chamador PRECISA registrar esta lib depois da guarda de sessão do
   módulo, nunca antes (as três empresas caíram nisso na extração: a chamada
   veio colada no topo do `handle`, antes da guarda rodar).
   ──────────────────────────────────────────────────────────────────────────── */

const { souAdmin } = require('../http/admin-da-sessao');
const VOL = require('../produto-volumes');   /* (21/12: o produto em mais de um volume — o GH1T em 2 caixas, o mesmo EAN) */
const PPM = require('../produto-peso-medida'), PVC = require('../produto-volumes-caixas');   /* (22/12: o peso e a medida de cada caixa dele) */
const { lerChaveAdmin } = require('../http/chave-admin');
const { escolher, POR_BUSCA } = require('./cadastro-do-sku');
const { _prodExcluido } = require('./produto-ativo');

/* 05/12 — o MESMO código (o SKU, sem diferença de maiúscula; ou o EAN bipado) no ÍNDICE de um catálogo → o item do índice
   ({ sku, nome, id, img, ean? }) | null. Só o índice: nenhuma chamada ao Bling (é perguntado a cada bipe do WMS) */
/* 30/12: as chaves do índice com as do EAN que o produto não tem mais (`velho` — lib/checkout/produtos) por último: a primeira de cada SKU é a que se mostra */
const chavesDeAgora = (idx) => { const ks = Object.keys(idx || {}), velha = (k) => !!(idx[k] && idx[k].velho); return ks.filter((k) => !velha(k)).concat(ks.filter(velha)); };
function noIndice(idx, q) {
  const s = String(q == null ? '' : q).trim(), S = s.toUpperCase(), dig = /^\d{8,14}$/.test(s) ? s : '';
  if (!s || !idx || typeof idx !== 'object') return null;
  if (dig && idx[dig] && idx[dig].sku) return idx[dig];
  for (const k of chavesDeAgora(idx)) {
    const it = idx[k];
    if (!it || !it.sku) continue;
    if (String(it.sku).trim().toUpperCase() === S) return it;
    if (dig && (String(it.ean || '') === dig || (Array.isArray(it.eans) && it.eans.map(String).indexOf(dig) >= 0))) return it;
  }
  return null;
}
const doIndice = (it) => ({ id: it.id || null, sku: it.sku, nome: it.nome || '', ean: it.ean || '', estoque: null, localizacao: '', img: it.img || '' });

function criar(cfg0) {
  /* 17/11 (montarCheckout, passo 20): `empresa` no lugar do prefixo — o prefixo sai do contrato (quem passar o prefixo fica com o seu) */
  const cfg = (cfg0 && cfg0.prefixo == null && cfg0.empresa) ? Object.assign({}, cfg0, { prefixo: require('./config-empresa').prefixoDe(cfg0.empresa) }) : cfg0;
  for (const n of ['prefixo', 'json', 'blingGet', 'ehAdmin', 'skuEanCache', 'lerIndiceEan',
                   'salvarNoIndiceEan', 'getPossiveisGtins', 'produtoDetalhe', 'primeiraImagem',
                   'locCache', 'localizacaoDeProduto', 'indexarCatalogoCompleto', 'getIdxStatus']) {
    if (!cfg || cfg[n] == null) throw new Error('lib/checkout/rotas-catalogo: falta ' + n);
  }
  const { prefixo, json, blingGet, ehAdmin, skuEanCache, lerIndiceEan, salvarNoIndiceEan,
          getPossiveisGtins, produtoDetalhe, primeiraImagem, locCache, localizacaoDeProduto,
          indexarCatalogoCompleto, getIdxStatus } = cfg;
  /* 07/12 (WMS v120 — o dono: "O ideal é o ean do SKU valer… O EAN tem q conversar la com o Bling. Senao pode acabar dando erro
     depois no checkout offline pra expedir pedido"): o EAN que a EXPEDIÇÃO aceita (o 1º código de barras do produto no Bling
     — lib/checkout/produtos › primeiroEan, o mesmo que o checkout guarda em cada peça do pedido) e os da 📦 caixa vão junto do
     produto achado: a tela do WMS confere o código bipado com eles. As três empresas passam (o index de cada uma) */
  const primeiroEan = typeof cfg.primeiroEan === 'function' ? cfg.primeiroEan : null;
  const codigosDaEmbalagem = typeof cfg.codigosDaEmbalagem === 'function' ? cfg.codigosDaEmbalagem : null;
  /* (v120, Codex #1181) o detalhe do produto fica guardado no servidor sem prazo (lib/checkout/produtos — o ciclo zera):
     quem precisa do EAN de AGORA (a etiqueta; o código que não conferiu, bipado de novo depois de corrigir no Bling) pede
     `fresco` e o detalhe é lido de novo no Bling. Sem `esquecerDetalhe` no contexto, o guardado */
  const esquecerDetalhe = typeof cfg.esquecerDetalhe === 'function' ? cfg.esquecerDetalhe : null;
  const lerDetalhe = (id, op) => { if (op && op.fresco && esquecerDetalhe) esquecerDetalhe(id); return produtoDetalhe(id); };
  /* 12/12 — O ATALHO DA TABELA DO BLING (lib/galpao-catalogo › acharId — a planilha que a ⚙️ Configurações sobe; o dono: "Faz
     tudo" e "E se eu atualizar algum EAN no bling?"): o código → o ID → o DETALHE do Bling, CONFERIDO (o código ou o EAN de agora
     tem que bater — a tabela é de quando a planilha foi exportada). Não bateu, ou a tabela não tem (ou não lê): a busca segue
     como sempre — o Bling manda. O detalhe conferido é o de AGORA, lido no Bling (o guardado não expira: o SKU renomeado depois
     de achado pela tabela ainda passaria pelo velho — Codex #1270); 1 chamada, contra o ?codigo= da busca de sempre. `CACHE_DIR`
     e `esquecerDetalhe` são opcionais (sem eles, sem atalho) */
  const tabelaDir = cfg.CACHE_DIR || null;
  const daTabela = async (q, tipo, confere) => {
    const id = tabelaDir && esquecerDetalhe ? require('../galpao-catalogo').acharId(tabelaDir, q, tipo) : null;   /* (a tabela que não lê: null — nunca derruba) */
    if (!id) return null;
    const det = await lerDetalhe(id, { fresco: true });
    return det && confere(det) ? det : null;
  };

  /* 02/12 — a busca por nome é uma função (a rota e a VIZINHA no galpão usam a mesma): os produtos do índice desta
     empresa que casam com `q` (já sem acento e sem caixa), sem kit, um por SKU — sem ordem (quem chama ordena) */
  const simples = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  /* a linha da lista de um produto do índice. Produto sem EAN entra no índice com a chave sintética "sku:<codigo>" (ver
     salvarNoIndiceEan) — só é EAN de verdade se a chave for só dígitos. 23/09 — a foto vem do índice, gravada pela varredura do
     catálogo: buscá-la aqui seria uma chamada ao Bling por resultado, a cada tecla digitada */
  const linhaDoIndice = (chave, it) => ({ sku: it.sku, nome: it.nome || '', id: it.id || null, ean: /^\d+$/.test(chave) ? chave : '', img: it.img || '' });
  /* (v125) os produtos de um índice por SKU (sem kit, como a busca por nome; o primeiro de cada SKU) → Map(SKU em maiúsculas →
     a linha). Uma passada por busca (Codex #1193: procurar o par varrendo o índice inteiro a cada resultado era quadrático — 11 s
     com 5 mil produtos em cada empresa, segurando o servidor) */
  function porSkuDe(idx) {
    const m = new Map();
    for (const chave of chavesDeAgora(idx)) {
      const it = idx[chave];
      if (!it || !it.sku || it.kit === true) continue;
      const k = String(it.sku).toUpperCase();
      if (!m.has(k)) m.set(k, linhaDoIndice(chave, it));
    }
    return m;
  }
  /* 22/12 (Codex #1452) — a busca por NOME também diz o produto em 2+ volumes (o `volumes` da busca por código): quem escolhe pelo
     nome no 📍 Mapeamento precisa do aviso "aqui conte só a CAIXA 1". O registro da empresa, lido UMA vez por lista (nada de Bling);
     só marca o que tem 2+ — o registro que não lê não marca nada (o aviso não aparece; a contagem segue como sempre) */
  function comVolumes(itens) {
    if (!tabelaDir || !itens.length) return itens;
    const l = VOL.ler(tabelaDir);
    if (!l.ok) return itens;
    /* (22/12) e o peso e a medida de cada caixa (`vol_caixas`, como na busca por código; null = o registro delas não leu) */
    const cxs = PVC.ler(tabelaDir);
    const caixasDo = (k, n) => { if (!cxs.ok) return null; const o = {}; for (let i = 1; i <= n; i++) if (cxs.skus[k] && cxs.skus[k][i]) o[i] = cxs.skus[k][i]; return PVC.paraTela(o); };
    return itens.map((it) => { const k = it && it.sku ? String(it.sku).trim().toUpperCase() : '', v = k ? l.skus[k] : null; return v && v.volumes >= 2 ? Object.assign({}, it, { volumes: v.volumes, vol_caixas: caixasDo(k, v.volumes) }) : it; });
  }
  function itensPorNome(q, idx) { return comVolumes(itensPorNomeCru(q, idx)); }
  function itensPorNomeCru(q, idx) {
    const vistos = new Set();
    const itens = [];
    for (const chave of chavesDeAgora(idx)) {
      const it = idx[chave];
      if (!it || !it.sku || vistos.has(it.sku)) continue;
      if (!simples(it.nome).includes(q) && !simples(it.sku).includes(q)) continue;
      /* 22/09 — KIT fora da lista. O dono: "80-AE-8F-125mm-KIT40 é um kit; se eu tentar
         incluir no Bling, vai dar erro — tenho que incluir o produto pai". Quem conta
         inventário são os COMPONENTES dele (10-AE-8F-125mm-g24 e -g40), que são produtos
         normais e continuam aparecendo aqui. Variação também aparece: ela é contável.
         A marca vem da indexação (`formato === 'E'`). Índice antigo, sem a marca, não
         esconde nada — e por isso o LANÇAMENTO também confere, que é onde não pode passar. */
      if (it.kit === true) continue;
      vistos.add(it.sku);
      /* produto sem EAN entra no índice com a chave sintética "sku:<codigo>" (ver
         salvarNoIndiceEan) — só é EAN de verdade se a chave for só dígitos */
      itens.push(linhaDoIndice(chave, it));
      /* 23/09 — ERA AQUI O BUG: um `break` cortava em 30 (depois em 2000, Codex #521 P2)
         ANTES da ordenação logo abaixo. Sobravam os N primeiros na ordem interna do índice
         — ordem de inserção, arbitrária —, não os N primeiros alfabéticos. Sem teto nenhum
         aqui: o laço já percorre TODO o índice pra filtrar por nome/SKU, então não juntar
         tudo em `itens` antes de ordenar só reintroduzia o mesmo bug num teto mais alto — e
         era pior ainda com o modo "tudo" virando padrão: a tela diria "2000 de 2000
         resultado(s)" como se fosse tudo, escondendo exatamente os que faltavam. O catálogo
         cabe de sobra em memória (a varredura completa da Girassol, a maior, é da ordem de
         milhares de produtos). */
    }
    return itens;
  }
  /* (v125) com a vizinha, o mesmo nome e SKU pode vir das duas empresas: a dona desempata (a desta empresa, sem `empresa`, antes) */
  const ordemNome = (a, b) => {
    const c = String(a.nome).localeCompare(String(b.nome), 'pt-BR');
    if (c !== 0) return c;
    const s = String(a.sku).localeCompare(String(b.sku), 'pt-BR');
    return s !== 0 ? s : String(a.empresa || '').localeCompare(String(b.empresa || ''), 'pt-BR');
  };

  /* 02/12 — achar o produto por SKU/EAN é uma função (a rota e a VIZINHA no galpão usam a mesma). `modo`:
       'tudo'   — o caminho inteiro, na ordem de sempre (é o que a rota faz sem a vizinha);
       'barato' — o que é rápido: o SKU no Bling e o EAN pelo que já está em disco (o `so_indice=1` de sempre);
       'caro'   — só o que o 'barato' pulou: os filtros de EAN do Bling e o código que É o número digitado.
     A busca com a vizinha faz barato aqui → barato lá → caro aqui → caro lá: o produto da vizinha bipado pelo EAN não
     espera esta empresa varrer o Bling atrás de um código que não é dela.
     `op` (v120): { fresco } — o detalhe lido de novo no Bling; { sku } — SÓ pelo SKU (a etiqueta: o SKU que é um número de
     8 a 14 dígitos não é procurado como EAN — Codex #1181) */
  /* 30/12 — O CADASTRO EXCLUÍDO NO BLING (o dono: "Nunca pode ter produto no WMS q não esteja vinculado no Bling"). A etiqueta velha de um produto excluído abria ele como se valesse. Só na busca
     do WMS (`op.mortos`, a lista que a rota passa): o excluído não é resposta — vale o vivo com o mesmo EAN, ou com o mesmo SKU (o cadastro refeito: a tela diz que o código não confere). Não
     tem nenhum: ele fica anotado em `op.mortos` e a rota o responde com `excluido` (o recado), que a tela mostra e não deixa lançar. Nas outras buscas (o checkout, o Devoluções — a peça que
     volta pode ser de um produto já excluído), como sempre */
  function respostaDoMorto(det) {
    const sku = String(det.codigo || ''), SC = require('../galpao-sem-cadastro');
    return { id: det.id || null, sku, nome: det.nome || '', ean: getPossiveisGtins(det)[0] || '', estoque: null, localizacao: '', img: primeiraImagem(det), excluido: SC.recado((tabelaDir && SC.doSku(tabelaDir, sku)) || { sku, motivo: 'excluido' }) };
  }
  async function acharProduto(q, modo, op) {
    const mortos = op && Array.isArray(op.mortos) ? op.mortos : null;
    let morto = null;
    const vivo = (det) => { if (!mortos || !det || !_prodExcluido(det)) return det; morto = morto || det; return null; };
    const r = await acharVivo(q, modo, op, vivo, () => morto);
    if (!r && morto && !mortos.some((m) => m.eu === _eu)) mortos.push({ eu: _eu, p: respostaDoMorto(morto) });
    return r;
  }
  async function acharVivo(q, modo, op, vivo, morto) {
    const barato = modo !== 'caro', caro = modo !== 'barato';
    const dig = q.replace(/\D/g, '');
    const pareceEan = dig.length >= 8 && dig.length <= 14 && /^\d+$/.test(q.replace(/\s/g, ''));
    let prod = null;
    const porSku = async (codigo) => {
      const base = String(codigo || '').trim();
      /* (12/12) pela tabela: o detalhe direto, se o código dele ainda é este, na mesma caixa — senão as 3 caixas */
      const t = vivo(await daTabela(base, 'codigo', (det) => String(det.codigo || '').trim() === base));
      if (t) return t;
      const variantes = [...new Set([base, base.toUpperCase(), base.toLowerCase()])];
      for (const v of variantes) {                           // ?codigo= do Bling é case-sensitive → tenta as 3 caixas
        const r = await blingGet(`/produtos?codigo=${encodeURIComponent(v)}&limite=${POR_BUSCA}`);
        const it = escolher(r.ok && r.data && r.data.data, v).provavel;   /* (29/12) o produto DESTE código, nunca o 1º da lista (lib/checkout/cadastro-do-sku) */
        if (it) return vivo(await lerDetalhe(it.id, op));
      }
      return null;
    };
    /* um filtro de EAN da listagem do Bling: o que ele trouxer precisa ter o EAN no detalhe */
    const temOEan = (det) => getPossiveisGtins(det).some((e) => String(e).replace(/\D/g, '') === dig);
    const peloFiltro = async (campo) => {
      const r = await blingGet(`/produtos?${campo}=${encodeURIComponent(campo === 'gtins[]' ? dig : q)}&limite=5`);
      for (const it of (r.ok && r.data && r.data.data) || []) {
        if (!it.id) continue;
        const det = await lerDetalhe(it.id, op);
        if (det && temOEan(det) && vivo(det)) return det;
      }
      return null;
    };
    if (op && op.sku) return barato ? await porSku(q) : null;
    if (barato && !pareceEan) prod = await porSku(q);                 // SKU é o caminho 100%
    if (barato && !pareceEan && !prod && op && op.mortos && !morto()) { const h = noIndice(lerIndiceEan(), q); if (h && h.id) vivo(await lerDetalhe(h.id, { fresco: true })); }   /* (30/12: a busca por código do Bling não mostra o excluído; o índice ainda lembra dele — só pra dizer o que houve) */
    if (!prod && dig.length >= 8) {                          // EAN: cache reverso → API do Bling
      if (barato) {
        /* 30/12 — O EAN CORRIGIDO NO BLING. O dono: "ajustei no bling agora pq o preto o correto ean é 7898680302698. deu algum erro no WMS?" O KJDD-E-060 preto e o dourado
           estavam com o MESMO EAN; trocado o do preto, os guardados daqui (o cache e o índice) seguiam dizendo que o 7898680302681 é do preto — e bipar o DOURADO abria o preto,
           sem outro jeito. O guardado diz o candidato; vale quem TEM o EAN no Bling agora. O que não tem mais (`velho`: a etiqueta antiga colada na caixa) só responde se nenhum
           outro produto tiver — e aí a tela avisa que o código não confere, como antes */
        let velho = null;
        const confere = async (det) => {
          if (!vivo(det) || temOEan(det)) return vivo(det);
          const d2 = esquecerDetalhe && !(op && op.fresco) && det.id ? await lerDetalhe(det.id, { fresco: true }) : null;   /* (o detalhe na memória pode ser de antes do EAN entrar no cadastro) */
          const v2 = vivo(d2);
          if (v2 && temOEan(v2)) return v2;
          velho = velho || v2 || (d2 ? null : det);
          return null;
        };
        const se = skuEanCache(), vistos = new Set();
        for (const sku of Object.keys(se).filter((k) => String(se[k]).replace(/\D/g, '') === dig).slice(0, 3)) { const det = await porSku(sku); if (det && det.id) vistos.add(String(det.id)); prod = await confere(det); if (prod) break; }
        if (!prod) {                                         // índice de EAN (cresce sozinho / indexação total) — rápido e confiável
          const hit = lerIndiceEan()[dig];
          if (hit && hit.id && !vistos.has(String(hit.id))) prod = await confere(await lerDetalhe(hit.id, op));
        }
        /* (12/12) pela tabela: o detalhe direto, se ele ainda tem este EAN (o do produto ou o da embalagem) — antes de varrer o Bling */
        if (!prod) prod = vivo(await daTabela(dig, 'ean', temOEan));
        if (!prod && !velho && morto() && morto().codigo) velho = await porSku(morto().codigo);   /* (30/12: excluído e refeito com o mesmo SKU — é a peça dele, com a etiqueta velha) */
        if (!prod && (velho || morto())) prod = (await peloFiltro('gtins[]')) || velho || null;   /* (30/12: o filtro que acha, 1 chamada — sem ele o 'barato' responderia o velho) */
      }
      if (!prod && caro && !morto()) {                              // último recurso: filtro do Bling (lento, pouco confiável) — pulado com so_indice=1
        /* 04/12 — O FILTRO DE EAN DA API v3 DO BLING É `gtins[]`. O dono bipou no 📍 Mapeamento o EAN de um produto criado no
           Bling naquele dia (7908840144843) e veio "não achei": o produto novo ainda não estava no índice (ele cresce na
           indexação e a cada busca que dá certo), e os quatro nomes de sempre — gtin, gtinTributario, ean, codigoBarras —
           não são parâmetros da listagem de produtos da v3: o Bling ignora e devolve o começo do catálogo (o "o ?gtin= do
           Bling não filtra" de 09/11). O da v3 é a lista `gtins[]` (o mesmo formato do `idsProdutos[]` dos saldos). Vai
           primeiro, só com os dígitos; o que vier ainda precisa ter o EAN no detalhe — se o Bling ignorar este também,
           ninguém casa e seguem os de sempre */
        for (const campo of ['gtins[]', 'gtin', 'gtinTributario', 'ean', 'codigoBarras']) {
          prod = await peloFiltro(campo);
          if (prod) break;
        }
      }
    }
    if (!prod && pareceEan && caro && !morto()) prod = await porSku(q);   // às vezes o código É o número digitado (3 chamadas ao Bling — pulado com so_indice=1)
    return prod;
  }
  /* o produto achado como a tela recebe (e ele entra no índice desta empresa) */
  function produtoDaResposta(prod) {
    salvarNoIndiceEan(prod);                                 // alimenta o índice — toda resolução entra no cache
    /* 30/12: e o peso, a medida e o custo que o Bling respondeu ficam na tabela do WMS (só grava se mudou; não gravar não impede o bipe) */
    if (tabelaDir) { const g = require('../galpao-catalogo').doDetalhe(tabelaDir, prod); if (!g.ok) console.warn('[catálogo] tabela do WMS: ' + g.erro); }
    /* 30/12: e o EAN de agora vai pra contagem do galpão (o card do 📍 Mapeamento mostrava o EAN errado até alguém lançar o produto de novo) */
    if (tabelaDir && primeiroEan) { const g = require('../galpao-estoque').criar({ arquivo: require('path').join(tabelaDir, 'galpao-estoque.json') }).eanDoBling(prod.id, primeiroEan(prod)); if (!g.ok) console.warn('[catálogo] EAN na contagem do galpão: ' + g.erro); }
    const est = prod.estoque || {};
    let localizacao = localizacaoDeProduto(prod);            // 1º: Bling (fonte da verdade)
    if (!localizacao) {                                      // 2º: cache local (localização editada pelo painel)
      const lc = locCache(); const sk = prod.codigo || '';
      localizacao = lc[sk] || lc[sk.toUpperCase()] || lc[sk.toLowerCase()] || '';
    }
    return {
      id: prod.id || null,   // Codex #528 (P2): sem isto o caminho de SKU/EAN escaneado não tinha
                              // como linkar pro estoque no Bling — só a busca por nome recebia o id
      sku: prod.codigo || '',
      nome: prod.nome || '',
      ean: getPossiveisGtins(prod)[0] || '',
      estoque: (est.saldoVirtualTotal != null ? est.saldoVirtualTotal : (est.saldoVirtual != null ? est.saldoVirtual : null)),
      localizacao: localizacao,
      img: primeiraImagem(prod),
      /* (v120) o EAN que a expedição aceita ('' = o produto está sem EAN no Bling) e os da 📦 caixa */
      ...(primeiroEan && codigosDaEmbalagem ? { ean_bling: /^\d{8,14}$/.test(String(primeiroEan(prod) || '')) ? String(primeiroEan(prod)) : '', caixa: [...codigosDaEmbalagem(prod)] } : {}),
      ...(ehPai(prod) ? { pai: true } : ehKit(prod) ? { kit: true } : {}),
      ...comPesoMedida(prod, volumesDaResposta(prod))
    };
  }
  /* 21/12 — O PRODUTO EM MAIS DE UM VOLUME (lib/produto-volumes, docs/PRODUTO-VOLUMES.md — o dono: "GH1T-parte2 … imprimisse isso num
     cód d barras" e "se atualizar o sistema nosso tem q pegar essa informação de volumes"): o detalhe do Bling que traz o campo Volumes
     é gravado lá na hora (doBling — o que o admin marcou manda); a resposta leva quantos volumes valem (`volumes`, só quando não é 1 —
     null: o arquivo não lê, não se sabe) e o do Bling (`volumes_bling`, quando ≥ 2). Sem a pasta da empresa (CACHE_DIR), nada */
  /* 24/12 — O PRODUTO SEM PESO OU SEM MEDIDA (lib/produto-peso-medida — o dono: "obrigatório, se tiver sem peso e sem medidas, pede pro
     estoquista fazer isso"): `pm_falta` = o que não tem nem no Bling nem informado no WMS ([] = tem tudo; null = o detalhe não disse: ninguém é obrigado). O
     pai e o kit não se lançam; o de 2+ volumes tem o peso e a medida de cada caixa (vol_caixas) */
  function comPesoMedida(prod, r) {
    if (!tabelaDir || ehPai(prod) || ehKit(prod) || r.volumes !== undefined) return r;
    const f = PPM.falta(tabelaDir, prod), b = f && f.length ? PPM.doBling(prod) : null;
    return Object.assign(r, { pm_falta: f }, b ? { pm_bling: b } : {});   /* (Codex #1687: o que o Bling TEM vai junto — o informado é conferido contra ele) */
  }
  function volumesDaResposta(prod) {
    const r = {};
    if (!prod || !prod.codigo) return r;
    const vb = Number(prod.volumes);
    let gravou = null;
    if (tabelaDir && prod.volumes != null && Number.isFinite(vb)) gravou = VOL.doBling(tabelaDir, prod.codigo, Math.floor(vb));
    if (tabelaDir) {
      /* (Codex #1437) o Volumes do Bling que não deu pra gravar: o registro ficou com o de antes — não se sabe (null), nunca o 1 */
      const n = gravou && gravou.ok === false ? null : VOL.volumesDe(tabelaDir, prod.codigo);
      if (n !== 1) r.volumes = n;
      /* 22/12 — o PESO e a MEDIDA de cada caixa (lib/produto-volumes-caixas — o dono: o estoquista no 📍 Mapeamento e o admin na
         busca do produto, "os 2 podem"): `vol_caixas` = { 1: { kg?, medida? }, 2: … } só das informadas ({} = nenhuma); null = o
         arquivo não leu (não se sabe — a tela não mostra campo vazio como se ninguém tivesse informado). Sem o nome de quem informou */
      if (n >= 2) {
        const cx = PVC.caixasDe(tabelaDir, prod.codigo);
        r.vol_caixas = null;
        if (cx.ok) r.vol_caixas = PVC.paraTela(cx.caixas);
      }
    }
    if (Number.isInteger(vb) && vb > 1) r.volumes_bling = vb;
    return r;
  }
  /* 21/12 — o código lido é o VOLUME N de um produto marcado aqui ("GH1T-parte2")? → o produto (pelo SKU), com `parte` e `volumes` |
     { erro } (marcado, sem aquele volume) | null (não é: a busca segue como sempre) */
  /* Codex #1437: a parte é conferida DEPOIS de ler o produto — o detalhe do Bling pode ter acabado de mudar os volumes (o Volumes
     que caiu pra 1, ou subiu e abriu uma parte nova). Saídas: o produto com a parte | { erro } (marcado, sem aquele volume; ou
     marcado e o SKU não achado) | null (não é parte de nada: a busca segue) */
  async function acharParte(q, op) {
    const c = VOL.lerCodigo(q);
    if (!c || !tabelaDir) return null;
    const opSku = Object.assign({}, op || {}, { sku: true });
    const antes = VOL.parteDe(tabelaDir, q);   /* (só pra saber se ele já era de um produto marcado, quando o SKU não for achado) */
    const prod = await acharProduto(c.sku, 'tudo', opSku);
    if (!prod || String(prod.codigo || '').trim().toUpperCase() !== c.sku.toUpperCase()) {
      return antes ? { erro: 'o ' + c.sku + ' (do volume ' + c.parte + ') não foi achado no Bling' } : null;
    }
    const r = await respostaDe(prod, opSku);   /* (o detalhe grava o Volumes do Bling — volumesDaResposta) */
    if (r.volumes === null) return { erro: 'os volumes do ' + c.sku + ' não deram pra ler agora — tente de novo' };
    const pt = VOL.parteDe(tabelaDir, q);
    if (!pt) return null;   /* (1 volume: o código não é parte de nada — a busca segue como sempre) */
    if (pt.erro) return { erro: pt.erro };
    return Object.assign(r, { parte: pt.parte, volumes: pt.volumes, codigo_lido: String(q).trim() });
  }
  /* 10/12 (WMS v139) — O PRODUTO PAI (grade: `formato` V no Bling) não tem estoque nem etiqueta próprios: o estoque é dos filhos.
     O dono, depois de um dia de etiquetas do pai (JZDW-5) coladas nas caixas do filho (JZDW-5A) e recusadas só na entrada na
     posição: "pq não bloqueia logo o produto pai? Já avisa antes … De repente se digitar o produto pai, dar as opções da grade
     pro funcionário escolher, mostrar quais são os produtos filho". O pai achado vem com `pai: true` e a GRADE (os filhos, como
     a tela recebe qualquer produto — o código do filho pode vir vazio na lista do pai: o detalhe de cada um, como o
     good-drive-imagens faz). O filho que o Bling não devolveu fica de fora (nunca um código chutado). `op.sku` (a etiqueta
     confere só o produto): sem a grade */
  /* 10/12 (WMS v141) — O KIT também não se lança nem tem etiqueta no WMS: o estoque é dos produtos dele. O dono: "checa se KIT no
     WMS dá barrada, tipo q fizemos ontem com produto PAI … ou q então mostre os produtos unitários individuais q compõem esse KIT
     … Mas nunca 1 kit no WMS". Kit = composição (`estrutura.componentes` — ou os outros nomes que a trava do lançamento lê,
     lib/checkout/rotas-contagem › ehKitNoBling) ou `formato` E. O kit achado vem com `kit: true` e, na mesma `grade`, os produtos
     dele (o detalhe de cada um, pelo `produto.id` do componente) com `qtd_no_kit` — quantos vão no kit. Produto que também é kit
     ou pai não é opção (o filho dele, sim, achado por ele mesmo) */
  const MAX_GRADE = 30;
  function ehPai(prod) { return String((prod && prod.formato) || '').toUpperCase() === 'V'; }
  function componentesDe(prod) {
    const c = (prod && ((prod.estrutura && (prod.estrutura.componentes || prod.estrutura.itens)) || prod.composicao || prod.componentes)) || [];
    return Array.isArray(c) ? c : [];
  }
  function ehKit(prod) { return componentesDe(prod).length > 0 || String((prod && prod.formato) || '').toUpperCase() === 'E'; }
  /* 28/12 — o Bling disse quantos vão no kit (inteiro, de 1 pra cima)? Sem isso o 1 é só o que a tela mostra: não serve pra multiplicar o pacote */
  const qtdCerta = (v) => { const n = Number(v.quantidade || v.qtd); return Number.isInteger(n) && n > 0; };
  async function respostaDe(prod, op) {
    const r = produtoDaResposta(prod);
    if (!(r.pai || r.kit) || (op && op.sku)) return r;
    const vs = r.pai ? (Array.isArray(prod.variacoes) ? prod.variacoes : []) : componentesDe(prod);
    const grade = [];
    for (const v of vs.slice(0, MAX_GRADE)) {
      const id = !v ? null : r.pai ? v.id : ((v.produto && v.produto.id) || v.idProduto || v.id);
      if (!id) continue;
      let det = null;
      try { det = await lerDetalhe(id, op); } catch (e) { det = null; }
      if (det && det.codigo && !ehPai(det) && !ehKit(det)) grade.push(r.pai ? produtoDaResposta(det) : Object.assign(produtoDaResposta(det), { qtd_no_kit: Number(v.quantidade || v.qtd) || 1 }, qtdCerta(v) ? {} : { qtd_no_kit_nao_dita: true }));
    }
    return Object.assign(r, { grade, grade_total: vs.length });
  }
  /* 02/12 — a VIZINHA no galpão (lib/checkout/galpao-vizinha): esta empresa se apresenta (o que a vizinha pode pedir a
     ela: achar por SKU/EAN e por nome, só leitura) e sabe achar a dela. Só vale pra quem a ficha põe em par */
  let _eu = null;
  try { const CE = require('./config-empresa'); _eu = cfg.empresa || Object.keys(CE.HISTORICO).find((id) => CE.prefixoDe(id) === prefixo) || null; } catch (e) { _eu = null; }
  /* 29/12 — o produto novo do Bling entra sozinho no índice (a busca por nome): quem toca é o agendador, de 10 em 10 min */
  if (_eu && tabelaDir) require('./produtos-novos-indice').registrar(_eu, { blingGet, lerIndiceEan, salvarNoIndiceEan, produtoDetalhe, esquecerDetalhe, CACHE_DIR: tabelaDir });
  if (_eu && tabelaDir) require('./completar-tabela-wms').registrar(_eu, { blingGet, lerIndiceEan, CACHE_DIR: tabelaDir, esquecerDetalhe });
  if (_eu && tabelaDir && esquecerDetalhe && primeiroEan) require('./aviso-bling').registrar(_eu, { produtoDetalhe, esquecerDetalhe, salvarNoIndiceEan, lerIndiceEan, primeiroEan, CACHE_DIR: tabelaDir });   /* 30/12: o Bling avisa na hora */
  const V = require('./galpao-vizinha');
  if (_eu) V.registrar(_eu, 'catalogo', {
    buscar: async (q, modo, op) => { const prod = await acharProduto(q, modo, op); return prod ? await respostaDe(prod, op) : null; },   /* (v139: o pai com a grade) */
    parte: (q, op) => acharParte(q, op),   /* (21/12: o volume N de um produto marcado NELA — o mesmo formato do acharParte daqui) */
    porNome: (q) => itensPorNome(q, lerIndiceEan()),
    /* 02/12 — o catálogo INTEIRO (o índice, só leitura) e quando foi indexado: a conferência de SKU/EAN repetido entre as
       duas empresas (lib/checkout/rotas-galpao-skus-repetidos) */
    /* 22/12 — o peso e a medida da caixa de um produto DELA, informados na tela da vizinha (rotas-produto-volumes): grava no registro dela */
    definirCaixa: (sku, parte, dados, por, agora) => (tabelaDir ? PVC.definir(tabelaDir, sku, parte, dados, por, agora) : { ok: false, st: 409, erro: 'esta empresa não guarda o peso e a medida das caixas' }),
    caixaGravada: (sku, parte) => { if (!tabelaDir) return null; const r = PVC.caixasDe(tabelaDir, sku); return r.ok && r.caixas ? r.caixas[Number(parte)] || null : null; },   /* (Codex #1700: o que a caixa já tem, pra conferir o envio parcial) */
    definirPesoMedida: (sku, dados, por, agora) => (tabelaDir ? PPM.definir(tabelaDir, sku, dados, por, agora) : { ok: false, st: 409, erro: 'esta empresa não guarda o peso e a medida dos produtos' }),   /* (24/12) */
    definirMedidaPeca: (sku, dados, por, agora) => (tabelaDir ? require('../galpao-medida-peca').definir(tabelaDir, sku, dados, por, agora) : { ok: false, st: 409, erro: 'esta empresa não guarda a medida das peças' }),   /* (01/01/2027) */
    comVolumes: (itens) => comVolumes(itens),   /* (22/12: o par que vem pelo SKU — a `contraparte` — também diz os volumes DELA) */
    indice: () => lerIndiceEan(),
    indiceEm: () => ((typeof getIdxStatus === 'function' && getIdxStatus()) || {}).fim || null,
    /* Codex #1093: o índice em disco tem TODO produto (o do EAN repetido dentro da empresa também) — o de antes, não */
    indiceCompleto: () => ((typeof getIdxStatus === 'function' && getIdxStatus()) || {}).todos_os_skus === true,
  });
  function comVizinha(urlObj) {
    if (!_eu || String(urlObj.searchParams.get('vizinha') || '') !== '1') return null;
    try { return V.de(_eu); } catch (e) { return null; }
  }

  return async function handle(req, res, urlObj, method) {
    const p = urlObj.pathname;

    /* ── BUSCA POR PARTE DO NOME (22/09) ─────────────────────────────────────
       O dono perguntou por que a contagem não usava a mesma busca do 🔎 do painel. Usava: as
       duas chamam /buscar-produto. O que a contagem tinha a mais era procurar por PARTE DO
       NOME, e isso nasceu na lib dela — lugar errado. Busca de produto pertence ao catálogo,
       e assim o painel das TRÊS ganha junto.

       ⚠️ NÃO TOCA NO BLING, de propósito. O nome é procurado no índice local que já existe: o
       funcionário digitando dispararia uma consulta por tecla, e a cota é da conta — a
       operação perde primeiro. SKU e EAN seguem no /buscar-produto, que vai ao Bling porque
       precisa do saldo e da foto do momento. */
    if (method === 'GET' && p === (prefixo + '/buscar-produto-nome')) {
      const bruto = String(urlObj.searchParams.get('q') || '');
      /* sem acento e sem caixa: quem digita "luminaria" quer achar "Luminária", e quem sabe
         escrever com acento já usaria o SKU */
      const q = bruto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
      if (q.length < 3) { json(res, 200, { ok: true, itens: [], erro: 'digite ao menos 3 letras' }); return true; }

      const idx = lerIndiceEan();
      let itens = itensPorNome(q, idx);
      /* 02/12 — `vizinha=1` (só a tela do WMS pede): junto, os produtos da empresa que divide o galpão com esta, com o
         nome dela em cada um. Vêm do índice DELA (nenhuma chamada ao Bling).
         (v125 — revisão de 08/12: "quando o mesmo SKU existe nas duas empresas, a busca por título ainda pode excluir o produto da
         vizinha — inclusive ao procurar um nome exclusivo dela") O MESMO SKU NAS DUAS: OS DOIS CANDIDATOS, como no bipe
         (`ambas` — o dono, 05/12: "perguntar se é da good ou girassol é simples e ao mesmo tempo genial"). A lista é a união por
         EMPRESA + PRODUTO: o que casou aqui e o que casou lá, cada um com a sua dona; e o SKU que casou só numa vem também da outra
         — a pessoa toca na de quem é a peça. Antes (Codex #1073) o desta empresa ficava e o da vizinha sumia, e o nome que só ela
         tem não achava nada; a regra de lá (a mesma peça não pode virar de uma dona numa busca e de outra noutra) continua: o SKU
         das duas sai sempre com as duas */
      const viz = comVizinha(urlObj);
      if (viz) {
        let dela = [], idxDela = null;
        try { dela = viz.catalogo.porNome(q) || []; } catch (e) { dela = []; }
        try { idxDela = typeof viz.catalogo.indice === 'function' ? viz.catalogo.indice() : null; } catch (e) { idxDela = null; }
        const up = (x) => String(x || '').toUpperCase();
        const daVizinha = (it) => Object.assign({}, it, { empresa: viz.id, empresa_nome: viz.nome });
        const deLa = dela.filter((it) => it && it.sku).map(daVizinha);
        const aqui = new Set(itens.map((it) => up(it.sku))), la = new Set(deLa.map((it) => up(it.sku))), extra = [];
        /* o par de quem casou (`contraparte`: não casou com o texto — vem pelo SKU; a tela mostra junto dos que casaram, sem tirar
           o lugar deles — Codex #1193). Os mapas por SKU, uma vez por busca e só se precisar */
        let meusPorSku = null, delaPorSku = null;
        for (const it of deLa) if (!aqui.has(up(it.sku))) {
          const m = (meusPorSku || (meusPorSku = porSkuDe(idx))).get(up(it.sku));
          if (m) { extra.push(Object.assign({}, m, { contraparte: true })); aqui.add(up(it.sku)); }
        }
        if (idxDela) for (const it of itens) if (!la.has(up(it.sku))) {
          const d2 = (delaPorSku || (delaPorSku = porSkuDe(idxDela))).get(up(it.sku));
          if (d2) { extra.push(Object.assign(daVizinha(d2), { contraparte: true })); la.add(up(it.sku)); }
        }
        /* (22/12, Codex #1452) o par que veio pelo SKU também diz os volumes — cada um pelo registro da DONA dele (uma leitura por empresa) */
        const marcados = (lista, f) => { try { const m = f(lista); return Array.isArray(m) && m.length === lista.length ? m : lista; } catch (e) { return lista; } };
        const extraMeus = marcados(extra.filter((x) => !x.empresa), comVolumes);
        const extraDela = marcados(extra.filter((x) => x.empresa), (l) => (typeof viz.catalogo.comVolumes === 'function' ? viz.catalogo.comVolumes(l) : l));
        itens = itens.concat(deLa, extraMeus, extraDela);
      }
      /* nome sozinho empata entre variações do mesmo produto pai — desempata por SKU pra dar
         uma ordem TOTAL e estável, que é o que o cursor abaixo depende pra não pular nem
         repetir item quando o catálogo muda entre uma página e a próxima (Codex #521 P2). */
      itens.sort(ordemNome);

      /* 23/09 — o dono pediu TUDO de uma vez por padrão, com a opção de ver em partes.
         `limite` ausente ou 0 = manda todos os que casaram a partir do cursor. Com `limite`,
         corta e informa o resto — é o modo em partes, que ele usa quando a lista fica grande
         demais pro celular do galpão.

         Paginação por CURSOR (nome, sku) do último item mostrado, não por offset numérico:
         offset é posição na lista de AGORA, e o índice muda sozinho (indexação em background,
         produto resolvido por outra busca) entre um "ver mais" e o outro. Um produto inserido
         ou removido antes da posição pedida deslocava offset numérico — repetindo ou pulando
         item sem avisar. O cursor reposiciona pelo CONTEÚDO do último item já mostrado, que
         uma mudança alheia no índice não desloca (Codex #521 P2). */
      const aposNome = String(urlObj.searchParams.get('apos_nome') || '');
      const aposSku = String(urlObj.searchParams.get('apos_sku') || '');
      /* (v125) o mesmo nome e SKU nas duas empresas: a dona desempata — só pra quem manda o cursor dela (sem ele, como antes) */
      const aposEmpresa = urlObj.searchParams.has('apos_empresa') ? String(urlObj.searchParams.get('apos_empresa') || '') : null;
      let inicio = 0;
      if (aposNome || aposSku) {
        inicio = itens.findIndex((it) => {
          const c = String(it.nome).localeCompare(aposNome, 'pt-BR');
          if (c !== 0) return c > 0;
          const s = String(it.sku).localeCompare(aposSku, 'pt-BR');
          return s > 0 || (s === 0 && aposEmpresa !== null && String(it.empresa || '').localeCompare(aposEmpresa, 'pt-BR') > 0);
        });
        if (inicio === -1) inicio = itens.length;   // cursor já era o último: acabou
      }
      const lim = Math.max(0, parseInt(urlObj.searchParams.get('limite') || '0', 10) || 0);
      const pagina = lim > 0 ? itens.slice(inicio, inicio + lim) : itens.slice(inicio);
      const ultimo = pagina[pagina.length - 1] || null;
      json(res, 200, {
        ok: true,
        itens: pagina,
        /* Codex #521 (P2): com cursor, `itens.length` conta TAMBÉM o que ficou pra trás dele
           — inclusive item inserido pela indexação depois que a pessoa começou a rolar. Aí a
           tela diria "30 de 51" e o "ver mais" nunca alcançaria os 51, porque o cursor pula o
           que foi inserido antes dele. O total tem que ser o que AINDA É ALCANÇÁVEL daqui. */
        total: inicio + itens.slice(inicio).length,
        tem_mais: inicio + pagina.length < itens.length,
        proximo_apos_nome: ultimo ? ultimo.nome : '',
        proximo_apos_sku: ultimo ? ultimo.sku : '',
        proximo_apos_empresa: ultimo ? (ultimo.empresa || '') : '',
        /* "vazio" e "incompleto" mandam fazer coisas OPOSTAS: um pede indexar o catálogo, o
           outro pede digitar outra coisa. Basta um produto ter passado por uma busca pro
           índice deixar de estar vazio sem estar completo. */
        indice_vazio: Object.keys(idx).length === 0,
        indice_completo: !!(cfg.getIdxStatus && (cfg.getIdxStatus() || {}).fim),
      });
      return true;
    }

    if (method === 'GET' && p === (prefixo + '/buscar-produto')) {
      const q = String(urlObj.searchParams.get('q') || '').trim();
      if (!q) { json(res, 200, { ok: false, erro: 'busca vazia' }); return true; }
      /* 09/11 — `so_indice=1`: responder SO pelo que ja esta em disco (cache reverso de EAN e
         indice EAN->id), sem o ultimo recurso de varrer o Bling. Quem pede e o Devolucoes, no
         "produto errado" (divergente): o estoquista bipa o codigo de barras da caixa e a resposta
         tem que vir em segundos; um codigo desconhecido estava custando 4 filtros x 5 detalhes +
         3 caixas de SKU (~25 chamadas na cota da empresa) e mais de 8 s — pra no fim nao achar
         (o `?gtin=` do Bling nao filtra). Com o flag, desconhecido = "nada encontrado" na hora. */
      const soIndice = String(urlObj.searchParams.get('so_indice') || '') === '1';
      const viz = soIndice ? null : comVizinha(urlObj);
      /* (v120) `fresco=1`: o detalhe lido de novo no Bling; `sku=1`: só pelo SKU — os dois, a etiqueta do WMS */
      const op = { fresco: String(urlObj.searchParams.get('fresco') || '') === '1', sku: String(urlObj.searchParams.get('sku') || '') === '1' };
      const mortos = String(urlObj.searchParams.get('vizinha') || '') === '1' && !soIndice ? (op.mortos = []) : [];   /* (30/12: o cadastro excluído — ver acharProduto) */
      const excluidoEm = (eu) => mortos.some((m) => m.eu === eu);
      const doMorto = () => { const m = mortos.find((x) => x.eu === _eu) || mortos[0]; return m ? Object.assign({}, m.p, m.eu === _eu || !viz ? {} : { empresa: viz.id, empresa_nome: viz.nome }) : null; };
      let prod = null;
      /* 21/12 — o VOLUME N ("GH1T-parte2", a etiqueta do painel): o de um produto daqui e, com a vizinha, o dela — com a MESMA escolha
         de empresa da busca de sempre (Codex #1437): `empresa=<uma das duas>` procura só nela; achou nas duas = `ambas` (a tela
         pergunta de quem é a peça). Não é parte de nada em nenhuma: a busca segue como sempre */
      if (VOL.lerCodigo(q)) {
        const soDela = !!viz && String(urlObj.searchParams.get('empresa') || '') === viz.id;
        const soAqui = !viz || (!!_eu && String(urlObj.searchParams.get('empresa') || '') === _eu);
        const daqui = soDela ? null : await acharParte(q, op);
        let dela = null;
        if (!soAqui && viz.catalogo && typeof viz.catalogo.parte === 'function') {
          try { dela = await viz.catalogo.parte(q, op); } catch (e) { dela = null; }
          if (dela && !dela.erro) dela = Object.assign({}, dela, { empresa: viz.id, empresa_nome: viz.nome });
        }
        const bom = (x) => x && !x.erro;
        if (bom(daqui) && bom(dela)) { json(res, 200, { ok: true, produto: daqui, ambas: [daqui, dela] }); return true; }
        if (bom(daqui) || bom(dela)) { json(res, 200, { ok: true, produto: bom(daqui) ? daqui : dela }); return true; }
        const erro = (daqui && daqui.erro) || (dela && dela.erro);
        if (erro) { json(res, 200, { ok: false, erro }); return true; }
      }
      if (viz) {
        /* 02/12 — `vizinha=1` (só a tela do WMS pede): não achou aqui pelo caminho rápido, pergunta à vizinha antes de
           varrer o Bling desta empresa. O que é da vizinha sai com o nome dela (a tela lança na contagem DELA) */
        const dela = async (modo) => { try { return await viz.catalogo.buscar(q, modo, op); } catch (e) { return null; } };
        /* `empresa=<a vizinha>`: a tela já sabe de quem é o produto (a etiqueta de uma linha DELA) — procura só nela, senão
           o mesmo SKU nas duas devolvia o desta empresa, com o EAN errado na etiqueta (Codex #1073) */
        if (String(urlObj.searchParams.get('empresa') || '') === viz.id) {
          const pv = await dela('tudo');
          const md = pv ? null : doMorto();
          json(res, 200, pv ? { ok: true, produto: Object.assign({}, pv, { empresa: viz.id, empresa_nome: viz.nome }) } : md ? { ok: true, produto: md } : { ok: false, erro: 'nada encontrado p/ "' + q + '" na ' + viz.nome });
          return true;
        }
        /* `empresa=<esta empresa>` (05/12): a pessoa já escolheu — é a daqui (o código está nas duas, abaixo) */
        const soDaqui = !!_eu && String(urlObj.searchParams.get('empresa') || '') === _eu;
        prod = await acharProduto(q, 'barato', op);
        let pv = prod || soDaqui ? null : await dela('barato');
        if (!prod && !pv && !excluidoEm(_eu)) prod = await acharProduto(q, 'caro', op);   /* (o excluído já disse de quem é o código NESTA empresa: varrer o Bling dela não acha outro. Na outra, sim — Codex #2605) */
        if (!prod && !pv && !soDaqui && !excluidoEm(viz.id)) pv = await dela('caro');
        const delaComNome = (x) => Object.assign({}, x, { empresa: viz.id, empresa_nome: viz.nome });
        /* 05/12 — O CÓDIGO NAS DUAS EMPRESAS (o dono: "perguntar se é da good ou girassol é simples e ao mesmo tempo genial
           forma de resolver"): achou de um lado, confere o MESMO código no índice do outro (só o índice, sem o Bling); tem →
           `ambas` (o daqui sem carimbo, o da vizinha com o nome dela) e a tela pergunta de quem é a peça — nunca escolhe pelo
           login. Índice que não lê = segue como antes (o que achou) */
        if (!soDaqui && (prod || pv)) {
          let outro = null;
          try { outro = noIndice(prod ? (typeof viz.catalogo.indice === 'function' ? viz.catalogo.indice() : null) : lerIndiceEan(), q); } catch (e) { outro = null; }
          if (outro && !(pv && mortos.some((m) => m.eu === _eu && String(m.p.id) === String(outro.id)))) {   /* (30/12: o daqui é o excluído — a peça é da vizinha) */
            const daqui = prod ? await respostaDe(prod, op) : doIndice(outro), dela = pv ? delaComNome(pv) : delaComNome(doIndice(outro));
            json(res, 200, { ok: true, produto: prod ? daqui : dela, ambas: [daqui, dela] });
            return true;
          }
        }
        if (!prod && pv) {
          /* (v120) o código só está na VIZINHA, mas o MESMO SKU existe AQUI (no Bling daqui, com outro EAN): a peça pode ser
             daqui com o EAN desatualizado no Bling — vai junto (`mesmo_sku_aqui`) e a tela não lança calada na vizinha. O SKU
             daqui pelo ÍNDICE (o código da vizinha não espera esta empresa varrer o Bling); só achado, o detalhe dele (o EAN de
             agora) — e se o Bling daqui JÁ TEM este código (o índice daqui é que estava velho), ele está nas duas: `ambas`, a tela
             pergunta de quem é a peça. (O SKU digitado que só está lá: o índice daqui com ele já deu `ambas` acima.) Sem as peças
             do EAN no contexto, como antes */
          if (primeiroEan && codigosDaEmbalagem && pv.sku) {
            const S = String(pv.sku).trim().toUpperCase();
            let it = null, aqui = null;
            try { it = noIndice(lerIndiceEan(), S); } catch (e) { it = null; }
            if (it && it.id && String(it.sku || '').trim().toUpperCase() === S) { try { aqui = await lerDetalhe(it.id, op); } catch (e) { aqui = null; } }
            if (aqui && !_prodExcluido(aqui) && String(aqui.codigo || '').trim().toUpperCase() === S) {
              const daqui = produtoDaResposta(aqui);
              if (daqui.ean_bling === q || daqui.caixa.some((c) => String(c).replace(/\D/g, '') === q)) json(res, 200, { ok: true, produto: daqui, ambas: [daqui, delaComNome(pv)] });
              else json(res, 200, { ok: true, produto: delaComNome(pv), mesmo_sku_aqui: daqui });
              return true;
            }
          }
          json(res, 200, { ok: true, produto: delaComNome(pv) });
          return true;
        }
      } else prod = await acharProduto(q, soIndice ? 'barato' : 'tudo', op);
      if (!prod && mortos.length) { json(res, 200, { ok: true, produto: doMorto() }); return true; }
      if (!prod) { json(res, 200, { ok: false, erro: 'nada encontrado p/ "' + q + '"' + (soIndice ? ' (so indice)' : '') }); return true; }
      json(res, 200, { ok: true, produto: await respostaDe(prod, op) });
      return true;
    }
    if (method === 'GET' && p === (prefixo + '/indexar-catalogo')) {
      const op = String(urlObj.searchParams.get('op') || '');
      if (!souAdmin(req, ehAdmin)) { json(res, 200, { ok: false, precisa_admin: true, erro: 'só admin pode indexar' }); return true; }
      if (getIdxStatus().rodando) { json(res, 200, { ok: true, started: false, jaRodando: true, status: getIdxStatus() }); return true; }
      /* 23/09 — `?profundo=1` busca o detalhe de TODOS os produtos, que é o único jeito de
         saber quem é kit: a listagem pode dizer "S" pra algo com composição. Custa ~9.000
         chamadas a mais na Girassol e mais de uma hora, então NÃO é o padrão — o dono dispara
         com o galpão parado. Sem o parâmetro, a varredura segue rápida e serve pra nome e foto. */
      const profundo = String(urlObj.searchParams.get('profundo') || '') === '1';
      indexarCatalogoCompleto({ profundo });                       // dispara em background (não aguarda)
      json(res, 200, { ok: true, started: true, profundo });
      return true;
    }
    /* 23/09 — DEBUG do produto CRU, portado da AMB (que já tinha) pras três empresas — e as
       três tinham o MESMO bloco duplicado depois da guarda de sessão. Ficam removidos daqui
       pra frente (Codex, P2): esta rota intercepta primeiro pelo mesmo prefixo e path, e as
       cópias das três empresas nunca mais eram alcançadas — inclusive perdendo silenciosamente
       o `campos_detalhe` que elas devolviam. Restaurado abaixo pra manter o contrato.
       Existe por um motivo prático: a varredura profunda leva 3 horas, e conserto baseado em
       suposição sobre o que o Bling devolve custa uma rodada inteira pra descobrir que errou.
       Esta rota responde em segundos: mostra `formato`, `estrutura` e `variacao` como vieram.
       Admin, e não é chamada por nada automático. */
    /* Codex #520 (P2): `/debug-produto/` JÁ EXISTE na AMB e na GOOD, com outro conteúdo
       (estoque e localização). Esta lib é registrada ANTES delas, então a minha rota tapava as
       duas — um nome repetido derrubando ferramenta de diagnóstico alheia, que é o tipo de
       coisa que só se descobre na hora em que se precisa dela.
       Renomeada pra `/debug-produto-cru/`, que também diz melhor o que ela faz. */
    if (method === 'GET' && p.startsWith(prefixo + '/debug-produto-cru/')) {
      const op = String(urlObj.searchParams.get('op') || '');
      /* 10/12 — a ADMIN_KEY conferida AQUI (o dono, com a chave na URL e numa janela anônima: {"ok":false,"erro":"só admin"}).
         `/debug-…` é rota da trava central da raiz (lib/http/rotas-protegidas › ehRotaCentralAdmin): ela exige a chave, e por
         isso a porta da empresa (lib/checkout/portao-sessao) deixa o caminho passar sem olhar chave nem sessão — o `souAdmin`
         sozinho nunca dava admin aqui, e a rota respondia "só admin" a todo mundo. As outras de depuração conferem a chave
         elas mesmas (lib/checkout/diagnostico-empresa); esta passa a conferir também */
      const comChave = !!process.env.ADMIN_KEY && lerChaveAdmin(req, urlObj) === process.env.ADMIN_KEY;
      if (!comChave && !souAdmin(req, ehAdmin)) { json(res, 403, { ok: false, erro: 'só admin' }); return true; }
      const sku = decodeURIComponent(p.split('/').filter(Boolean).pop() || '');
      const lista = await blingGet(`/produtos?codigo=${encodeURIComponent(sku)}&limite=${POR_BUSCA}`);
      const veio = (lista.data && lista.data.data) || [], certo = escolher(veio, sku).provavel;
      const item = certo || veio[0];   /* (29/12) o DESTE código; sem ele, o 1º — com `outro_codigo`, pra quem lê não tomar um pelo outro */
      let raw = null, detStatus = null;
      if (item && item.id) {
        const r = await blingGet(`/produtos/${item.id}`);
        detStatus = r.status;
        raw = (r.data && r.data.data) || null;
      }
      /* 10/12 (WMS passo 5 — o DUN da 📦 caixa): o dono pôs um DUN de teste num produto pra descobrir como o Bling o
         devolve. `campos_detalhe` só dá os NOMES; `embalagem` dá os VALORES dos campos de caixa/volume (campo que o Bling
         não mandou some do JSON — os nomes que vieram estão em `campos_detalhe`). `?tudo=1` devolve o detalhe inteiro,
         caso o DUN venha com outro nome. `da_lista.codigo`: o filtro `codigo=` do Bling pode trazer outro produto */
      const tudo = String(urlObj.searchParams.get('tudo') || '') === '1';
      json(res, 200, {
        sku,
        outro_codigo: item && !certo ? true : undefined,
        da_lista: item ? { id: item.id, codigo: item.codigo, nome: item.nome, formato: item.formato, idProdutoPai: item.idProdutoPai } : null,
        detalhe_status: detStatus,
        nome_detalhe: raw && raw.nome,
        campos_detalhe: raw ? Object.keys(raw) : null,
        formato_detalhe: raw && raw.formato,
        tem_estrutura: !!(raw && raw.estrutura),
        estrutura: (raw && raw.estrutura) || null,
        variacao: (raw && raw.variacao) || null,
        embalagem: raw ? { gtin: raw.gtin, gtinEmbalagem: raw.gtinEmbalagem, duns: raw.duns, volumes: raw.volumes, itensPorCaixa: raw.itensPorCaixa } : null,
        detalhe: tudo ? raw : undefined,
      });
      return true;
    }

    if (method === 'GET' && p === (prefixo + '/indexar-status')) {
      json(res, 200, { ok: true, status: getIdxStatus(), produtos_novos: require('./produtos-novos-indice').estado(_eu), tabela_wms: require('./completar-tabela-wms').estado(_eu) });
      return true;
    }
    return false;
  };
}

module.exports = { criar };
