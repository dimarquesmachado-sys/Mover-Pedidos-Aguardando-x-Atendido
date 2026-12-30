'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   Leitura e cache de produtos do checkout — código único das três empresas (14/09/2026).

   Passo 1 da Fase 3 da auditoria: os arquivos ainda ESPELHADOS viram import direto
   da lib. Este era um deles — triplicado, com diferença ZERO depois de normalizar
   a tag da empresa. O verificador segurava a divergência, mas segurar não é o mesmo
   que eliminar: as três cópias continuavam existindo e um conserto ainda precisava
   ser lembrado três vezes.

   O que entra por parâmetro: a TAG do log (GIRABKP, AMBBKP, GOODBKP), que é o que
   diz de qual empresa é a linha quando se lê o log do serviço.
   ──────────────────────────────────────────────────────────────────────────── */

function criar(cfg) {
  for (const n of ['tag', 'base']) {
    if (!cfg || cfg[n] == null) throw new Error('lib/checkout/produtos: falta ' + n);
  }
  const { tag } = cfg;
  //  amb-checkout-offline · módulo produtos  (extraído do index.js — Lote 1)
  // ════════════════════════════════════════════════════════════════════════
  'use strict';
  const fs    = require('fs');
  const path  = require('path');
  const fetch = require('node-fetch');
  const { escolher, POR_BUSCA } = require('./cadastro-do-sku');
  const { dimDoBling } = require('./medida-produto');   /* 09/12: a medida do produto (o 2º passo das ONDAS) */
  /* `base` é da PASTA da empresa (cada uma tem o seu) e por isso entra por injeção — o
     require relativo apontaria pra dentro da lib e quebrou no primeiro teste. */
  const base = cfg.base;
  const { BLING_BASE, CACHE_DIR, SIT_ATENDIDO, SIT_VERIFICADO, SYNC_ON, JANELA_DIAS, PAUSA_MS, RETENCAO_DIAS, ETIQ_FORMATO, CRON_EXPR,
  MANIFEST_FILE, SKU_EAN_FILE, CONFERIDOS_FILE, RESERVAS_FILE, RESERVA_TTL_MS, KIT_CACHE_FILE, LOC_FILE, LOC_LOG_FILE, EAN_INDEX_FILE,
  ARQUIVO_DIR, ARQUIVO_DIAS, SMTP_HOST, SMTP_PORT, EMAIL_USER, EMAIL_PASS, EMAIL_DEST, SCHEMA, LOJA_MKT, MKT_NOME,
  sleep, ensureDir, readJson, writeJson, dataISO, json, html, manifest, salvarManifest, skuEanCache, locCache, salvarLoc,
  salvarSkuEan, lerIndiceEan, lerReservas, lerOperadores, lerAdmins, ehAdmin, blingGet, blingWrite, moverSituacao } = base;

  let _prodCache = new Map();
  function limparProdCache() { _prodCache = new Map(); }   // rodarCiclo chama p/ zerar o cache de produto por ciclo
  /* 02/12 — esquece UM produto: a próxima leitura dele vai ao Bling. Quem precisa do dado de AGORA (a relação das
     localizações, na varredura profunda do catálogo — Codex #1075) chama antes de ler; o cache não tem prazo */
  function esquecerDetalhe(id) { for (const k of [id, String(id), Number(id)]) _prodCache.delete(k); }   /* (30/12: a busca guarda pelo número e o relógio pelo texto — é o mesmo produto) */

  function getPossiveisGtins(obj) {
  if (!obj) return [];
  const c = [
    obj.gtin, obj.ean, obj.codigoBarras, obj.gtinEan, obj.gtinTributario,
    obj.codigo_barras, obj.codigoDeBarras, obj.codBarras, obj.codigobarras,
    obj.gtinEmbalagem, obj.gtin_embalagem, obj.codigoBarrasTributario,
    obj.eanTributario, obj.gtinEanTributario,
    obj.tributavel && obj.tributavel.gtin, obj.tributavel && obj.tributavel.ean,
    obj.tributacao && obj.tributacao.gtin, obj.tributacao && obj.tributacao.ean,
    obj.tributario && obj.tributario.gtin, obj.tributario && obj.tributario.ean
  ];
  if (obj.tributacao) {
    /* 23/09 — ESTA VARREDURA PEGAVA O NCM. Ela aceitava QUALQUER valor de `tributacao` com 8+
       caracteres, e o NCM mora ali: "84672100", "68053020". O dono viu na tela da contagem
       ("está trazendo a informação do NCM") e o rótulo errado era o menor dos problemas —
       NCM tem 8 dígitos, que é exatamente o formato de um EAN-8. Ele entrava no índice de EAN
       como se fosse código de barras, então bipar um EAN-8 de verdade podia cair no produto
       errado, e a busca por dígitos ficava poluída.
       Agora só entram as chaves que SÃO de código de barras. A varredura larga existia pra
       cobrir nome de campo que o Bling mudasse; o custo dela era alto demais. */
    for (const [k, v] of Object.entries(obj.tributacao)) {
      if (typeof v !== 'string' || v.length < 8) continue;
      if (!/gtin|ean|barras/i.test(k)) continue;   // ncm, cest, origem e afins ficam de fora
      c.push(v);
    }
  }
  return c.filter(Boolean).map(String);
  }
  /* 06/12 — os códigos que são SÓ da 📦 EMBALAGEM (o "GTIN/EAN da embalagem" do Bling — a caixa do fornecedor): na separação pela
     posição, bipado, conta a caixa inteira e não uma peça (o dono: "Se ler da caixa, sucesso. Senão, vai ter que bipar as 10
     vezes o código EAN do produto"). O índice marca a chave dele com `emb` → Set dos dígitos (o mesmo código também na peça —
     cadastro trocado — fica de fora: na dúvida, é peça) */
  /* 10/12 — O `gtinEmbalagem` DA API NÃO É A CAIXA: é o "GTIN/EAN tributário" da tela do Bling. O dono trocou só esse campo num
     produto (KJDD-L-013-PRETO) e a API devolveu o número novo em `gtinEmbalagem`. É o código da UNIDADE pro imposto (vai na NF-e)
     — o dono: "a gente sempre cadastrou o GTIN/EAN e o GTIN/EAN tributário iguais no Bling … o mesmo EAN do produto q vai na
     caixa, unitário do produto". Lido como caixa, um tributário diferente (erro de cadastro, ou alguém pondo ali o código da caixa,
     o que ainda estragaria a NF-e) fazia um bipe contar a caixa inteira na separação: número errado. O código da caixa é o DUN
     (docs/NORTE-WMS.md), e a API não entregou o DUN da variação (10/12: `duns: []` com o DUN salvo na tela — no detalhe do filho
     e no do pai). Até a fonte do DUN estar provada, NENHUM código é da caixa → Set vazio; a marca `emb` do índice e a conferência
     da caixa continuam prontas, sem fonte. O tributário segue como código da PEÇA (getPossiveisGtins) */
  function codigosDaEmbalagem() { return new Set(); }

  function primeiroEan(produto) {
  const g = getPossiveisGtins(produto);
  return g.find(x => /^\d{8,14}$/.test(x)) || g[0] || null;
  }

  function primeiraImagem(prod) {
  if (!prod) return null;
  if (prod.imagemURL) return prod.imagemURL;
  const im = (prod.midia && prod.midia.imagens) || {};
  const ext = im.externas;
  if (ext && ext[0] && ext[0].link) return ext[0].link;
  // 11/08: os KITS (10x, 7x, 6x…) apareciam sem foto no TOP Produtos mesmo tendo imagem no
  // Bling — porque a imagem deles é INTERNA (arquivo enviado), e aqui só se lia a externa.
  const int = im.internas;
  // Codex (#183): o campo que traz a URL utilizável da imagem interna é `linkMiniatura`.
  // Sem ele, esta correção não corrigia nada — os kits continuavam sem foto nas 3 empresas.
  if (int && int[0] && (int[0].link || int[0].url || int[0].linkMiniatura))
    return int[0].link || int[0].url || int[0].linkMiniatura;
  const url = im.imagensURL;
  if (url && url[0] && (url[0].link || url[0])) return url[0].link || url[0];
  return null;
  }

  function localizacaoDeProduto(prod) {
  if (!prod) return '';
  const e = prod.estoque || {};
  return String(e.localizacao || prod.localizacao || '').trim();
  }

  async function localizacaoPorSku(sku) {
  try {
    const { ok, data } = await blingGet(`/produtos?codigo=${encodeURIComponent(sku)}&limite=${POR_BUSCA}`);
    const item = escolher(ok && data && data.data, sku).provavel;   /* (29/12) o produto DESTE código, nunca o 1º da lista */
    if (!item) return '';
    let loc = localizacaoDeProduto(item);
    if (!loc && item.id) { const det = await produtoDetalhe(item.id); loc = localizacaoDeProduto(det); }
    return loc || '';
  } catch (e) { return ''; }
  }

  /* 30/12 (Codex #2577) — a VARIAÇÃO vem do Bling às vezes só com o atributo no nome ("COR:preto"), e o índice guarda com o do pai na frente ("Lustre 060 COR:preto" — a indexação, os
     produtos novos). Gravar o detalhe por cima (o bipe, o aviso do Bling) tirava o produto da busca por nome: o começo que o índice já tem deste mesmo produto fica, com o atributo de agora */
  function nomeComPai(prod, idx) {
    const nome = String(prod.nome || ''), atributo = nome.split(':')[0].trim();
    if (!(prod.variacao && atributo && nome.includes(':'))) return nome;
    for (const k of Object.keys(idx)) {
      const it = idx[k]; if (!it || String(it.id) !== String(prod.id)) continue;
      const antes = String(it.nome || ''), i = antes.toLowerCase().lastIndexOf(' ' + atributo.toLowerCase() + ':');
      if (i > 0) return antes.slice(0, i) + ' ' + nome;
    }
    return nome;
  }
  function salvarNoIndiceEan(prod) {
  try {
    if (!prod || !prod.id) return;
    const eans = getPossiveisGtins(prod).map(e => String(e).replace(/\D/g, '')).filter(e => e.length >= 8);
    const embs = codigosDaEmbalagem(prod);   /* (06/12: o da 📦 embalagem leva a marca `emb`) */
    const idx = lerIndiceEan();
    let mudou = false;
    /* Codex #511 (P2): esta função regrava a entrada inteira sempre que um SKU/EAN é resolvido
       — inclusive quando quem chamou foi a própria contagem abrindo um kit por SKU exato. O
       objeto novo não trazia `kit`, então a marca que a indexação completa (ciclo.js) tinha
       posto sumia, e o kit voltava a aparecer na busca por nome até a próxima reindexação
       total. `formato` já vem no detalhe do produto (mesmo campo que `ehKitNoBling` e o
       indexador completo leem) — recalcula em vez de perder.
       Codex #514 (P2): a mesma perda valia pra `img` — abrir um produto por SKU exato ou por
       nome apagava a foto que a indexação completa tinha gravado, e ela só voltava na próxima
       reindexação total. `prod` aqui já é o detalhe completo (mesmo objeto que a rota usa pra
       responder `img: primeiraImagem(prod)`), então recalcula em vez de perder. */
    /* e se o detalhe vier SEM imagem (produto só com foto interna que a API não devolveu
       naquela chamada, por exemplo), preserva a que já estava no índice em vez de apagar:
       recalcular é o certo, zerar não. */
    const imgAntes = (() => {
      for (const e of eans) { if (idx[e] && idx[e].img) return idx[e].img; }
      const porSku = prod.codigo && idx['sku:' + prod.codigo];
      return (porSku && porSku.img) || '';
    })();
    const novo = { sku: prod.codigo || '', nome: nomeComPai(prod, idx), id: prod.id,
                   /* Codex #515 (P2): recalcular só pelo `formato` APAGAVA o veredito da
                      varredura profunda. O caso é exatamente o que ela existe pra resolver:
                      composição cujo detalhe ainda reporta "S", ou pai de grade "V". Abrir o
                      produto pela busca marcava kit:false e o kit voltava a aparecer.
                      Mesma regra do indexador: composição decide, formato reforça; e quando
                      NÃO dá pra afirmar, preserva o que já estava em vez de negar. */
                   kit: (() => {
                     const cmp = (prod.estrutura && (prod.estrutura.componentes || prod.estrutura.itens))
                              || prod.composicao || prod.componentes || null;
                     const fmt = String(prod.formato || '').toUpperCase();
                     if (Array.isArray(cmp) && cmp.length > 0) return true;
                     if (fmt === 'E' || fmt === 'V') return true;
                     /* sem composição no objeto e formato não conclusivo: se a varredura já
                        disse que é kit, ela sabia mais — o detalhe dela foi buscado de propósito */
                     const antes = (() => {
                       for (const e of eans) { if (idx[e] && idx[e].kit != null) return idx[e].kit; }
                       const ps = prod.codigo && idx['sku:' + prod.codigo];
                       return (ps && ps.kit != null) ? ps.kit : null;
                     })();
                     if (antes === true && !Array.isArray(cmp)) return true;
                     return false;
                   })(),
                   img: primeiraImagem(prod) || imgAntes || '' };
    if (eans.length) {
      /* Codex #514 (P1, 2ª leva): `lerIndiceEan()` só mantém uma chave de 8 dígitos se o valor
         gravado DECLARA aquele número como o próprio código de barras (`it.ean === chave`) — é
         assim que ela distingue um EAN-8 de verdade de um NCM que sobrou de antes do conserto do
         coletor. Sem `ean` aqui, TODO EAN-8 legítimo escrito por esta função caía no mesmo balde
         do NCM e era apagado na leitura seguinte — o índice nunca teve esse marcador, a regra
         "estreita" da limpeza nunca preservou nada na prática. */
      const todos = [...new Set(eans)];   /* Codex #1093 (4ª): mais de um EAN — todos em cada chave (a regra da indexação completa) */
      for (const e of eans) {
        const comMarca = Object.assign({}, novo, { ean: e }, todos.length > 1 ? { eans: todos } : {}, embs.has(e) ? { emb: true } : {});
        if (JSON.stringify(idx[e]) !== JSON.stringify(comMarca)) {
          const antes = idx[e];
          idx[e] = comMarca; mudou = true;
          /* Codex #1093 (P2): o produto que tinha este EAN (outro da MESMA empresa com o mesmo código de barras), se ficou
             sem chave nenhuma, fica pela do SKU dele — não some da busca por nome nem da conferência de SKU entre as
             empresas (a mesma regra da indexação completa, lib/checkout/ciclo-empresa) */
          /* (Codex #1093, 2ª: o MESMO produto — mesmo id — com o SKU trocado no Bling não é outro produto: o SKU velho não fica) */
          if (antes && antes.sku && antes.sku !== comMarca.sku && String(antes.id) !== String(comMarca.id) && !Object.keys(idx).some((k) => idx[k] && idx[k].sku === antes.sku)) {
            idx['sku:' + antes.sku] = Object.assign({}, antes);
          }
        }
      }
    } else if (prod.codigo) {
      /* Codex (P2): produto sem GTIN cadastrado nunca entrava aqui, e a busca por
         nome da contagem de estoque (que só olha este índice) nunca alcançava quem
         não tem código de barras — exatamente os produtos que mais precisam de
         busca por nome, porque não têm um código curto pra digitar. Chave
         sintética prefixada porque uma chave de EAN de verdade é só dígitos: sem
         o prefixo um SKU numérico de 8+ dígitos poderia colidir com um EAN real
         no lookup por dígitos do /buscar-produto. */
      const chave = 'sku:' + prod.codigo;
      if (JSON.stringify(idx[chave]) !== JSON.stringify(novo)) { idx[chave] = novo; mudou = true; }
    }
    /* 30/12 — o código trocado no Bling: a entrada `sku:` do código velho deste MESMO produto sai (a do EAN já foi trocada acima) — a busca por nome mostraria os dois */
    /* (Codex #2539) e a de um EAN que ele não tem mais fica (a etiqueta velha da caixa), com o código de hoje: com o velho, a busca por nome mostraria os dois e a próxima troca passaria batida */
    if (prod.codigo) for (const k of Object.keys(idx)) if (idx[k] && String(idx[k].id) === String(prod.id) && idx[k].sku !== prod.codigo) { if (k.startsWith('sku:')) delete idx[k]; else idx[k] = Object.assign({}, idx[k], { sku: prod.codigo }); mudou = true; }
    /* (30/12, o KJDD-E-076-GOLD: o Bling já tinha o EAN novo e a foto do estoque mostrava o antigo) o EAN que este código não tem mais leva a marca `velho`: a etiqueta antiga ainda acha o
       produto, mas quem MOSTRA o EAN (a busca por nome, a foto do estoque) usa o de agora. Pelo id ou pelo SKU: o cadastro excluído e refeito tem outro id */
    if (prod.codigo) for (const k of Object.keys(idx)) if (/^\d{8,14}$/.test(k) && idx[k] && !idx[k].velho && !eans.includes(k) && (String(idx[k].id) === String(prod.id) || idx[k].sku === prod.codigo)) { idx[k] = Object.assign({}, idx[k], { velho: true }); mudou = true; }
    if (mudou) writeJson(EAN_INDEX_FILE, idx);
  } catch (e) {}
  }

  async function eanDoItem(produtoId, sku, cacheEan) {
  if (sku && Object.prototype.hasOwnProperty.call(cacheEan, sku)) return cacheEan[sku];
  let ean = null;
  try {
    if (produtoId) {
      const { data } = await blingGet(`/produtos/${produtoId}`);
      ean = primeiroEan(data && data.data);
    }
    if (!ean && sku) {
      await sleep(PAUSA_MS);
      const { data } = await blingGet(`/produtos?codigo=${encodeURIComponent(sku)}&limite=${POR_BUSCA}`);
      ean = primeiroEan(escolher(data && data.data, sku).provavel);   /* (29/12) o EAN de outro produto faria a conferência aceitar a peça errada */
    }
  } catch (e) { /* sem scope Produtos → ean=null */ }
  if (sku) cacheEan[sku] = ean;
  return ean;
  }

  async function produtoDetalhe(id) {
  if (!id) return null;
  if (_prodCache.has(id)) return _prodCache.get(id);
  let prod = null;
  for (let tent = 0; tent < 2 && !prod; tent++) {       // 2 tentativas: drible de rate-limit transitório
    if (tent) await sleep(PAUSA_MS * 3);
    try {
      const r = await blingGet(`/produtos/${id}`);
      prod = (r.ok && r.data && r.data.data) ? r.data.data : null;
    } catch (e) {}
  }
  if (prod) { try { Object.defineProperty(prod, '_lido_em', { value: Date.now(), configurable: true }); } catch (e) { /* objeto fechado: sem a hora */ } }   /* (30/12, Codex #2536: a tabela do WMS não troca o mais novo por um guardado) */
  if (prod) _prodCache.set(id, prod);                   // só cacheia SUCESSO — nunca fixa uma falha (vazio)
  return prod;
  }

  async function infoProduto(id, cacheEan) {
  const prod = await produtoDetalhe(id);
  await sleep(PAUSA_MS);
  const sku = (prod && prod.codigo) || '';
  let ean = prod ? primeiroEan(prod) : null;
  if (sku) { if (ean) cacheEan[sku] = ean; else if (cacheEan[sku]) ean = cacheEan[sku]; }
  return { sku, ean, descricao: (prod && prod.nome) || '', img: primeiraImagem(prod), loc: localizacaoDeProduto(prod), dim: dimDoBling(prod), volumes_bling: (prod && prod.volumes != null && Number.isFinite(Number(prod.volumes))) ? Math.floor(Number(prod.volumes)) : null };   /* (09/12: a medida — lib/checkout/medida-produto) */
  }

  return { getPossiveisGtins, codigosDaEmbalagem, primeiroEan, primeiraImagem, localizacaoDeProduto, localizacaoPorSku, salvarNoIndiceEan, eanDoItem, produtoDetalhe, infoProduto, limparProdCache, esquecerDetalhe };

}

module.exports = { criar };
