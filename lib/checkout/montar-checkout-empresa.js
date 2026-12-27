'use strict';
/* ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
   lib/checkout/montar-checkout-empresa.js — O CHECKOUT OFFLINE DA EMPRESA QUE SÓ EXISTE NO CONTRATO (18/12/2026).

   Auditoria do Codex de 14/12, A331: "a capacidade de checkout declara um caminho que o embarque fiscal não instala". A empresa
   nova recebia o fiscal montado pelo contrato (lib/fiscal/montar-empresa) e um nome de pasta de checkout por convenção
   (`<loja>-checkout-offline`) que não existia — o painel do galpão, o dashboard e as rotinas de venda dela não subiam. O dono:
   "embarcar novos CNPJs com o menos de dor possível"; "não precisar escrever dezenas de pastas iguais pra cada nova empresa".

   Aqui é a MESMA montagem do checkout da AMB (amb-checkout-offline/index.js, a empresa-modelo do painel — nivelar por cima),
   com a empresa como parâmetro: as mesmas peças do lib/checkout, na mesma ordem, com as rotas, a tag do log, o prefixo das envs
   e as pastas DESTA empresa. As três de pasta seguem com as pastas delas (carregam história — caminhos de token, envs sem
   prefixo, números do Bling delas); passá-las pra esta fábrica é um passo à parte, uma por vez.

   ⚠️ O QUE É DA EMPRESA E NÃO TEM PADRÃO (número errado é pior que número ausente — a regra do dono):
     · `<PREFIXO>SIT_ATENDIDO` — o id da situação "atendido" no Bling DELA (cada conta tem os seus);
     · `<PREFIXO>LOJA_MKT` — JSON { id da loja no Bling: canal } (ml, shopee, magalu, tiktok, amazon, …);
     · `<PREFIXO>ALIQ` — JSON { "AAAA-MM": alíquota % } e `<PREFIXO>ALIQ_RESERVA` (o mês sem alíquota usa a reserva — nunca 0);
     · o fiscal da empresa montado neste processo: o checkout usa os MESMOS gerenciadores de token (o refresh é de uso único).
   Faltou um deles → a montagem RECUSA dizendo o que falta ("checkout pendente"); quem monta (config/empresas.js) segue o boot das
   outras sem ela. O resto tem o padrão de sempre (pastas em /data por empresa, janelas, pausas, formato da etiqueta).
   O EMITENTE não entra na lista: a casa decidiu em 15/09 que ele é APRENDIDO do XML da primeira NF autorizada
   (lib/checkout/emitente-descobrir — "numa empresa nova, ninguém precisa digitar nada"). `<PREFIXO>EMITENTE` (JSON { razao,
   cnpj, ie, endereco }) é opcional: quem declara ganha do aprendido, e declarado errado é recusado.
   `<PREFIXO>` é o do checkout da empresa no contrato (config-empresa › prefixoEnv: a empresa "aurora" → AURORABKP_).
   ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────── */

const fs = require('fs');
const path = require('path');

const MKT_NOME = { ml: 'Mercado Livre', shopee: 'Shopee', amazon: 'Amazon', magalu: 'Magalu', tiktok: 'TikTok Shop', shein: 'Shein', leroy: 'Leroy Merlin', madeira: 'Madeira Madeira', outro: 'Outro' };
const CANAIS = new Set(Object.keys(MKT_NOME));
const URL_SHOPEE_PADRAO = 'https://girassol-shopee-sync-organizar-envio.onrender.com';

function _registro(opts) { return (opts && opts.registro) || require('../empresas/registro').carregar({ servico: 'mover-pedidos' }); }

/** a pasta do cache do checkout da empresa — UMA regra: o checkout lê dali e o F3 do fiscal grava ali as notas travadas
    (é o que as três fazem: <PREFIXO>CACHE_DIR, senão /data/cache-offline/<empresa>) */
function cacheDirDe(empresa, opts) {
  const ck = require('./config-empresa').configCheckout(empresa, { registro: _registro(opts) });
  const v = process.env[ck.prefixoEnv + 'CACHE_DIR'];
  return (v != null && String(v).trim() !== '') ? v : '/data/cache-offline/' + ck.id;
}
function _jsonDaEnv(nome) {
  const v = String(process.env[nome] || '').trim();
  if (!v) return { vazio: true };
  try { return { valor: JSON.parse(v) }; } catch (e) { return { erro: 'não é JSON válido' }; }
}

/**
 * Confere o que é DESTA empresa antes de montar. Não toca no Bling nem no disco.
 * @returns {{ ok: boolean, faltam: string[], cfg: object|null }}
 */
function conferirConfiguracao(empresa, opts) {
  const reg = _registro(opts);
  const faltam = [];
  const e = reg.obter(empresa);
  if (!e) return { ok: false, faltam: ['a empresa "' + empresa + '" não está no contrato'], cfg: null };
  if (reg.temCapacidade(e.id, 'checkout') !== true) return { ok: false, faltam: ['o contrato não dá a capacidade "checkout" a ' + e.id], cfg: null };
  const ck = require('./config-empresa').configCheckout(e.id, { registro: reg });
  const P = ck.prefixoEnv;

  const fiscais = (opts && opts.pecasFiscais) || require('../fiscal/montar-empresa').pecasDaEmpresa(e.id);
  if (!fiscais || !fiscais.tokenManager || !fiscais.mlTokenManager || !fiscais.mlApi) {
    faltam.push('o fiscal da empresa montado neste processo (lib/fiscal/montar-empresa) — o checkout usa os mesmos gerenciadores de token');
  }
  const sit = Number(process.env[P + 'SIT_ATENDIDO']);
  if (!(Number.isInteger(sit) && sit > 0)) faltam.push(P + 'SIT_ATENDIDO (o id da situação "atendido" no Bling desta empresa)');

  const lm = _jsonDaEnv(P + 'LOJA_MKT');
  let lojaMkt = null;
  if (lm.vazio) faltam.push(P + 'LOJA_MKT (JSON { "id da loja no Bling": "canal" })');
  else if (lm.erro || !lm.valor || typeof lm.valor !== 'object' || Array.isArray(lm.valor) || !Object.keys(lm.valor).length) faltam.push(P + 'LOJA_MKT ' + (lm.erro || 'tem que ser um objeto com pelo menos uma loja'));
  else {
    const ruins = Object.entries(lm.valor).filter(([id, c]) => !/^\d+$/.test(String(id)) || !CANAIS.has(String(c)));
    if (ruins.length) faltam.push(P + 'LOJA_MKT com loja/canal inválido (' + ruins.map(([id, c]) => id + '→' + c).join(', ') + '; canais: ' + [...CANAIS].join(', ') + ')');
    else lojaMkt = Object.fromEntries(Object.entries(lm.valor).map(([id, c]) => [String(id), String(c)]));
  }

  const em = _jsonDaEnv(P + 'EMITENTE');
  let emitente;   /* sem a env: undefined — o emitente vem do XML da 1ª NF (emitente-descobrir) */
  if (em.vazio) emitente = undefined;
  else if (em.erro || !em.valor || !em.valor.razao || !/^\d{14}$/.test(String(em.valor.cnpj || '').replace(/\D/g, '')) || !em.valor.endereco) {
    faltam.push(P + 'EMITENTE ' + (em.erro || 'precisa de razao, cnpj (14 dígitos) e endereco'));
  } else emitente = { razao: String(em.valor.razao), cnpj: String(em.valor.cnpj).replace(/\D/g, ''), ie: String(em.valor.ie || ''), endereco: String(em.valor.endereco) };

  const al = _jsonDaEnv(P + 'ALIQ');
  let aliq = null;
  if (al.vazio) faltam.push(P + 'ALIQ (JSON { "AAAA-MM": alíquota % })');
  else if (al.erro || !al.valor || typeof al.valor !== 'object' || !Object.keys(al.valor).length
    || Object.entries(al.valor).some(([m, v]) => !/^\d{4}-\d{2}$/.test(m) || !(Number(v) > 0))) faltam.push(P + 'ALIQ ' + (al.erro || 'com mês AAAA-MM e alíquota maior que zero'));
  else aliq = Object.fromEntries(Object.entries(al.valor).map(([m, v]) => [m, Number(v)]));
  const reserva = Number(process.env[P + 'ALIQ_RESERVA']);
  if (!(reserva > 0)) faltam.push(P + 'ALIQ_RESERVA (a alíquota de reserva do mês sem alíquota — nunca zero)');

  const lista = (nome) => { const j = _jsonDaEnv(P + nome); return Array.isArray(j.valor) ? j.valor.map(String) : []; };
  const cfg = {
    id: e.id, nome: e.nome || e.id, emp: ck.loja, modulo: ck.modulo, P, tag: ck.tag, loja: ck.loja, fiscais,
    SIT_ATENDIDO: sit, LOJA_MKT: lojaMkt, EMITENTE: emitente, ALIQ: aliq, ALIQ_RESERVA: reserva,
    ALIQ_APURADOS: lista('ALIQ_APURADOS'), UNS_FULL_CASA: lista('UNS_FULL_CASA'), UNS_EMISSAO_PROPRIA_CASA: lista('UNS_EMISSAO_PROPRIA_CASA'),
    madrugada: ck.madrugada, CACHE_DIR: cacheDirDe(e.id, { registro: reg }),
  };
  return { ok: faltam.length === 0, faltam, cfg: faltam.length ? null : cfg };
}

/* a "base" da empresa: a mesma de amb-checkout-offline/base.js, com as envs e as pastas DESTA */
function _criarBase(c) {
  const fetch = require('node-fetch');
  const P = c.P;
  const env = (k, padrao) => { const v = process.env[P + k]; return (v != null && String(v).trim() !== '') ? v : padrao; };
  const BLING_BASE = 'https://api.bling.com.br/Api/v3';
  const CACHE_DIR = c.CACHE_DIR;
  const garantirToken = (...a) => c.fiscais.tokenManager.garantirToken(...a);
  const cfg = {
    BLING_BASE, CACHE_DIR,
    SIT_ATENDIDO: c.SIT_ATENDIDO,
    SIT_DESPACHADOS: Number(env('SIT_DESPACHADOS', 0)) || 0,   /* 0 = o move do Full DESLIGADO até configurar o id desta conta */
    SIT_VERIFICADO: Number(env('SIT_VERIFICADO', 0)) || 0,
    SYNC_ON: env('SYNC_ON', '') === '1',
    JANELA_DIAS: Number(env('JANELA_DIAS', 60)),
    PAUSA_MS: Number(env('PAUSA_MS', 350)),
    RETENCAO_DIAS: Number(env('RETENCAO_DIAS', 7)),
    ETIQ_FORMATO: String(env('ETIQ_FORMATO', 'ZPL')).toUpperCase(),
    CRON_EXPR: env('CRON', '5,15,25,35,45,55 6-23 * * *'),
    MANIFEST_FILE: path.join(CACHE_DIR, 'manifest.json'),
    SKU_EAN_FILE: path.join(CACHE_DIR, 'sku-ean.json'),
    CONFERIDOS_FILE: path.join(CACHE_DIR, 'conferidos.json'),
    RESERVAS_FILE: path.join(CACHE_DIR, 'reservas.json'),
    RESGATES_FILE: path.join(CACHE_DIR, 'resgates-parados.json'),
    RESERVA_TTL_MS: 8 * 60 * 1000,
    KIT_CACHE_FILE: path.join(CACHE_DIR, 'kit-estrutura.json'),
    LOC_FILE: path.join(CACHE_DIR, 'sku-localizacao.json'),
    LOC_LOG_FILE: path.join(CACHE_DIR, 'localizacao-log.json'),
    EAN_INDEX_FILE: path.join(CACHE_DIR, 'ean-indice.json'),
    EAN_INDEX_STATUS_FILE: path.join(CACHE_DIR, 'ean-indice-status.json'),
    ARQUIVO_DIR: env('ARQUIVO_DIR', '/data/arquivo-' + c.id),
    ARQUIVO_DIAS: parseInt(env('ARQUIVO_DIAS', '45'), 10),
    SMTP_HOST: env('SMTP_HOST', ''),   /* sem servidor de e-mail inventado: sem a env, o envio diz o que falta */
    SMTP_PORT: parseInt(env('SMTP_PORT', '465'), 10),
    EMAIL_USER: env('EMAIL_USER', ''), EMAIL_PASS: env('EMAIL_PASS', ''), EMAIL_DEST: env('EMAIL_DEST', ''),
    SCHEMA: 6, LOJA_MKT: c.LOJA_MKT, MKT_NOME,
  };
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const fn = require('./base-funcoes').criar({
    contaPorteiro: c.id, tag: c.tag, envOperadores: P + 'OPERADORES', envAdmin: P + 'ADMIN',
    BLING_BASE, garantirToken, PAUSA_MS: cfg.PAUSA_MS,
    MANIFEST_FILE: cfg.MANIFEST_FILE, SKU_EAN_FILE: cfg.SKU_EAN_FILE, LOC_FILE: cfg.LOC_FILE, EAN_INDEX_FILE: cfg.EAN_INDEX_FILE,
    RESERVAS_FILE: cfg.RESERVAS_FILE, RESGATES_FILE: cfg.RESGATES_FILE, RESERVA_TTL_MS: cfg.RESERVA_TTL_MS,
    CONFERIDOS_FILE: cfg.CONFERIDOS_FILE, sleep,
  });
  return Object.assign({ tag: c.tag, fs, path, fetch, garantirToken, sleep }, cfg, fn);
}

/* a marca do painel do galpão: a mesma forma das três (painel-marca.js), com o nome do contrato e um emoji neutro */
function _marca(c, prefixo) {
  const svg = 'data:image/svg+xml,' + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>\ud83c\udfea</text></svg>");
  return {
    FAVICON: '<link rel="icon" href="' + svg + '">', LOGO: svg,
    TITULO: 'Checkout ' + c.nome, TITULO_H1: 'Checkout Offline · ' + c.nome, PREFIXO: prefixo, EMPRESA: c.emp, NOME: c.nome, TAG: c.tag,
    BOTOES_EXTRA: '<button class="btn sec sm" id="btnEtqMassa" onclick="window.open(\'' + prefixo + '/etiquetas-massa\',\'_blank\')" title="ADMIN: anexar etiquetas em MASSA (ZPL da Shopee — sobe o JSON identificado e cada etiqueta casa com o pedido pela NF)" style="display:none">\ud83d\udcce Etiquetas em massa</button>',
  };
}

/**
 * Monta o checkout offline da empresa do contrato. Lança "checkout pendente: …" quando falta o que é dela (quem chama decide).
 * @returns {{ id, nome, rotinas, routes, crons, bootstrap }} — a mesma forma dos módulos de checkout das três
 */
function montarCheckoutEmpresa(empresa, opts) {
  const conf = conferirConfiguracao(empresa, opts);
  if (!conf.ok) {
    throw new Error('checkout de "' + empresa + '" pendente — falta: ' + conf.faltam.join('; ') + ' — configure no Render, ou tire "checkout" das ' +
      'capacidades de ' + empresa + ' no contrato até lá, ou SKIP_EMPRESAS=' + empresa + ' (a empresa toda; só o checkout: SKIP_EMPRESAS=' +
      ((conf.cfg && conf.cfg.modulo) || (empresa + '-checkout-offline')) + ')');
  }
  const C = conf.cfg;
  const EMP = C.emp, ID = C.id, TAG = C.tag, P = C.P, MODULO = C.modulo, PREFIXO = '/' + MODULO;
  const { fiscais } = C;

  const { lerChaveAdmin } = require('../http/chave-admin');
  const { souAdmin } = require('../http/admin-da-sessao');
  const fetch = require('node-fetch');
  const base = _criarBase(C);
  const { CACHE_DIR, SIT_ATENDIDO, SIT_DESPACHADOS, SIT_VERIFICADO, SYNC_ON, JANELA_DIAS, PAUSA_MS, ETIQ_FORMATO, CRON_EXPR,
    MANIFEST_FILE, CONFERIDOS_FILE, RESERVAS_FILE, RESGATES_FILE, EAN_INDEX_FILE, LOC_LOG_FILE,
    ARQUIVO_DIR, SMTP_HOST, SMTP_PORT, EMAIL_USER, EMAIL_PASS, EMAIL_DEST, LOJA_MKT,
    sleep, ensureDir, readJson, writeJson, dataISO, json, html, manifest, salvarManifest, skuEanCache, locCache, salvarLoc,
    lerIndiceEan, lerReservas, lerOperadores, lerAdmins, ehAdmin, blingGet, blingWrite, moverSituacao } = base;
  const garantirToken = base.garantirToken;

  /* as peças que nas três são arquivos da pasta (nf.js, etiquetas.js, …) — as mesmas fábricas do lib/checkout */
  const nfMod = require('./nf-pedido').criarNfDaEmpresa(base, { rotulo: TAG, emitenteFallback: C.EMITENTE });
  const etiquetasMod = require('./etiquetas').criar({ tag: TAG, base });
  const comumMod = require('./comum').criar({ tag: TAG, base });
  const produtosMod = require('./produtos').criar({ tag: TAG, base });
  const arquivoMod = require('./arquivo-empresa').criar({ empresa: EMP, base });
  const separacaoMod = require('./separacao').criarSeparacao(base);
  const danfeMod = require('./danfe-simplificado');
  const fusaoMod = require('./fusao-etiqueta');
  const emailDocsMod = require('./email-docs').criar({ tag: TAG, base, pecas: { nf: nfMod, etiquetas: etiquetasMod, 'danfe-simplificado': danfeMod, 'fusao-etiqueta': fusaoMod } });
  const cicloMod = require('./ciclo-empresa').criarCiclo({
    base, nf: nfMod, etiquetas: etiquetasMod, comum: comumMod, produtos: produtosMod, arquivo: arquivoMod, separacao: separacaoMod,
    prefixoEnv: TAG, prefixoLog: TAG, empresaFiscal: ID, lojaShopee: C.loja,
    unsFullCasa: C.UNS_FULL_CASA, unsEmissaoPropriaCasa: C.UNS_EMISSAO_PROPRIA_CASA,
    mlTokenManager: () => fiscais.mlTokenManager, mlApi: () => fiscais.mlApi,
  });
  const marca = _marca(C, PREFIXO);
  const shopeeMod = require('./shopee-empresa').criarShopeeDaEmpresa({
    base, prefixo: PREFIXO,
    shopee: () => ({ url: process.env[P + 'SHOPEE_SYNC_URL'] || URL_SHOPEE_PADRAO, key: process.env[P + 'SHOPEE_SYNC_KEY'] || process.env.SHOPEE_SYNC_KEY || '', loja: process.env[P + 'SHOPEE_SYNC_LOJA'] || C.loja }),
    adsMaxDias: 180,
  });
  const rotasHistorico = (ctx) => require('./historico').rotasHistorico(Object.assign({
    empresa: EMP, modulo: MODULO, CACHE_DIR, CONFERIDOS_FILE, MANIFEST_FILE,
    garantirTokenML: () => fiscais.mlTokenManager.garantirTokenML(), pedirAoSync: (...a) => shopeeMod.pedirAoSync(...a),
    PAUSA_MS, readJson, writeJson, ehAdmin, blingGet, sleep, json, nfDoPedido: nfMod.nfDoPedido, detalhePedido: cicloMod.detalhePedido,
  }, ctx || {}));
  const { rotasPescaria } = require('./pescaria-empresa').criarPescaria({ base, prefixo: PREFIXO, empresa: EMP, mlTokenManager: () => fiscais.mlTokenManager });
  const canarioMod = require('./canario-integracoes').criarCanarioIntegracoes({ base, prefixo: PREFIXO, mlTokenManager: () => fiscais.mlTokenManager, empresa: EMP });
  const { rotasCanario, canarioCron } = canarioMod;
  const { rotasLimpeza } = require('./limpeza-expedicao').criarLimpeza({ base, prefixo: PREFIXO });
  const { rotasShopee, escrowDoPedido, escrowEmLote, coletarDevolucoes, coletarCarteira, pedirAoSync } = shopeeMod;
  const diagMod = require('./diagnostico-empresa').criarDiagnostico({ prefixo: PREFIXO, empresa: EMP, base, nf: nfMod, comum: comumMod, produtos: produtosMod,
    ciclo: cicloMod, danfeSimplificado: danfeMod, mlTokenManager: () => fiscais.mlTokenManager });

  /* ── daqui pra baixo, a montagem da AMB (amb-checkout-offline/index.js), com a empresa como parâmetro ── */
  const _estadoRotinas = require('./estado-rotinas').estadoDe(EMP);
  let DEFAULT_ALIQ_BK;   /* declarado abaixo; as peças o leem na hora (como na AMB) */
  let _histCache;
  const _canc = require('./cancelados-empresa').criarCanceladosDaEmpresa(EMP, {
    deps: () => ({ CACHE_DIR, CONFERIDOS_FILE, readJson, writeJson, blingGet, garantirToken, garantirSitCancel, supaCfg, path, fetch,
      DEFAULT_ALIQ_BK: DEFAULT_ALIQ_BK || 0, histCache: _histCache || null }),
  });
  const reaplicarImposto = (meses) => _canc.reaplicarImposto(meses);
  const varrerCancelados = (dias) => _canc.varrerCancelados(dias);
  const estadoCancelados = () => _canc.estadoCancelados();
  const { gerarDanfeSimplificado, gerarDanfeSimplificadoZPL } = danfeMod;
  const { fundirEtiquetaComDanfe } = fusaoMod;
  const QZ_CERT = (process.env[P + 'QZ_CERT'] || '').replace(/\\n/g, '\n').replace(/\r/g, '');
  const QZ_PRIVKEY = (process.env[P + 'QZ_PRIVKEY'] || '').replace(/\\n/g, '\n').replace(/\r/g, '');
  const VERSAO = require('./versao-checkout').servidor(MODULO);
  const _rotasPwa = require('./rotas-pwa').daEmpresa(EMP);
  const { SESS_TTL, SESS_COOKIE, assinarSessao, validarSessao } = require('./sessao-operador');
  const { _detalheBling } = require('./resgate-atendido');
  const { _moverAtendidoDesandando } = require('./resgate-atendido').criarResgateAtendido({ tag: TAG });
  {
    const _exp = require('./conferir-expedicao').conferir({
      rotulo: TAG, temExpedicao: _registro(opts).temCapacidade(ID, 'expedicao') === true, SIT_VERIFICADO, SIT_DESPACHADOS: SIT_DESPACHADOS || 0,
    });
    if (!_exp.ok) console.error(_exp.aviso);
  }
  const { nfDoPedido, serieDaNFdoPedido, baixarDanfe, baixarXmlNF, dadosNFSimp } = nfMod;
  const { baixarEtiquetaPDF, zplParaPdf, etiquetaPdf } = etiquetasMod;
  const { ehFlex, cronDeveriaTerRodado, bannerVolumeZpl } = comumMod;
  const { getPossiveisGtins, codigosDaEmbalagem, primeiroEan, primeiraImagem, localizacaoDeProduto, salvarNoIndiceEan, produtoDetalhe, esquecerDetalhe } = produtosMod;
  const { arquivarFinalizado } = arquivoMod;
  let _bf = { rodando: false, feitos: 0, total: 0, ok: 0, falhas: 0, iniciado_em: null };
  let _bfd = { rodando: false, feitos: 0, total: 0, ok: 0, falhas: 0, iniciado_em: null };
  let _skuInfoCache = null;
  let _mls = { rodando: false, feitos: 0, total: 0, ok: 0, falhas: 0, iniciado_em: null, erros: {}, amostras: [] };
  const backfillNFLocal = require('./backfill-nf-local').criarBackfillNFLocal({ ARQUIVO_DIR, CACHE_DIR, CONFERIDOS_FILE, path, readJson, writeJson });
  const { montarSeparacao, montarSeparacaoPorPedido } = separacaoMod;
  const { enviarEmailDocs } = emailDocsMod;
  const { detalhePedido, sincronizarConferidos, indexarCatalogoCompleto, rodarCiclo, getUltimoResumo, getUltimoSync, getIdxStatus,
    fullJaDespachado, unsFullEfetivas, UNS_EMISSAO_PROPRIA_CASA } = cicloMod;
  const SHOPEE_ENV_COOKIE = P + 'SHOPEE_COOKIE';
  const _shopeeSessao = require('./shopee-sessao').criar({ CACHE_DIR, readJson, writeJson, ensureDir, SHOPEE_ENV_COOKIE, TAG });
  const { shopeeSessaoLer, shopeeSessaoAtualiza, shopeeKeepAlive, SHOPEE_SESSAO_FILE, _shopeeHash, _urlStatus } = _shopeeSessao;
  let resolverProdutoPorSku, _limparSkuInfo;   /* da peça do produto ativo, abaixo */
  const _custoEmp = require('./custo-empresa').criar({ empresa: EMP, CACHE_DIR, path, fs, readJson, writeJson, blingGet,
    skuInfoCache: () => _skuInfoCache, histCache: () => _histCache });
  const { _ctxCusto, lerCustosManuais, comCustosManuais, lerVigencias, gravarVigencias, registrarCustoVigente, custoVigenteEm,
    lerDeParaSku, gravarDeParaSku, resolverDeParaSku, sugerirDeParaSku, resolverNomeSku, carregarCatalogoDePara, _hojeISO, _diaAntes,
    varrerFornecedores, reaplicarCusto, estadoReapCusto, estadoVarrerForn } = _custoEmp;
  const _rotVendas = require('./vendas-dia-empresa').criar({
    empresa: EMP, versaoCustos: 1,
    pecas: {
      get CACHE_DIR() { return CACHE_DIR; }, get CONFERIDOS_FILE() { return CONFERIDOS_FILE; }, get LOJA_MKT() { return LOJA_MKT; },
      get blingGet() { return blingGet; }, get readJson() { return readJson; }, get writeJson() { return writeJson; }, get json() { return json; },
      get nfDoPedido() { return nfDoPedido; }, get resolverProdutoPorSku() { return resolverProdutoPorSku; }, get custoEmpresa() { return _custoEmp; },
      get _mls() { return _mls; }, set _mls(v) { _mls = v; },
    },
  });
  const { _inferCanal, pescarDadosML, vendasSync, mlSyncFees, magaluFreteSkuLer, magaluMedidaSku } = _rotVendas;
  const _rotasCatalogo = require('./rotas-catalogo').criar({
    empresa: EMP, json, blingGet, ehAdmin, skuEanCache, lerIndiceEan, salvarNoIndiceEan, getPossiveisGtins, produtoDetalhe, primeiraImagem,
    locCache, localizacaoDeProduto, indexarCatalogoCompleto, getIdxStatus, primeiroEan, codigosDaEmbalagem, esquecerDetalhe, CACHE_DIR,
  });
  const MLB_FILE = () => path.join(CACHE_DIR, '_ml_billing.json');
  const _packsML = require('./packs-ml').criar({ MLB_FILE: (...a) => MLB_FILE(...a), readJson });
  const { _irmasDoPack } = _packsML;
  let _backfill;   /* o andamento do backfill desta empresa (abaixo) */
  const _canEmp = require('./canario-empresa').criarCanarioDaEmpresa(EMP, {
    deps: () => ({ blingGet, LOJA_MKT, irmasDoPack: _irmasDoPack, CACHE_DIR, pedirAoSync, fetch }),
    ocupado: () => ({ rodando: !!(_backfill && _backfill.rodando), de: _backfill && _backfill.de, ate: _backfill && _backfill.ate, do_ano: false }),
  });
  const _canario = _canEmp.estado;
  const coletarFinanceiroTikTok = require('../tiktok-financeiro').criarColetorDaEmpresa(EMP, { carregarTikTok: () => require('../../tiktok-oauth'), fs, path });
  let supaReq;   /* da peça do Supabase (abaixo) */
  const completarTarifaTikTok = require('../tiktok-completar').criarCompletadorDaEmpresa(EMP, {
    supaReq: (...a) => supaReq(...a), aoAtualizar: () => { for (const k of Object.keys(_histCache)) delete _histCache[k]; },
  });
  let _bfEmp, _mlBilling;   /* o backfill e o billing do ML desta empresa (abaixo) */
  const _noturna = require('./noturna-empresa').criar({
    empresa: EMP,
    pecas: {
      get backfill() { return _bfEmp; }, get canario() { return _canEmp; }, get cancelados() { return _canc; }, get mlBilling() { return _mlBilling; },
      get vendasDia() { return _rotVendas; }, get shopee() { return { pedirAoSync, coletarDevolucoes, coletarCarteira }; },
      get tiktokFinanceiro() { return coletarFinanceiroTikTok; }, get tiktokCompletar() { return completarTarifaTikTok; }, get canarioCron() { return canarioCron; },
      podarExpedicao: null,
      fotosCatalogo: require('./fotos-catalogo').criar({ blingGet, primeiraImagem, lerIndice: lerIndiceEan, EAN_INDEX_FILE, CACHE_DIR, readJson, writeJson }),
      pesosGalpao: require('../galpao-pesos').criar({ CACHE_DIR, blingGet }),
      jaCoubeGalpao: require('../galpao-ja-coube').criar({ CACHE_DIR }),
      kitsGalpao: require('../galpao-kits').criar({ CACHE_DIR, blingGet, empresa: EMP }),
      giroGalpao: require('../galpao-giro').criar({ CACHE_DIR, CONFERIDOS_FILE, empresa: EMP }),
      blingGet: (...a) => blingGet(...a),   /* 27/12: o valor da etiqueta nas vendas da Leroy (lib/checkout/etiqueta-frete-bling) */
      CACHE_DIR, readJson, writeJson, VERSAO, validarSessao, ehAdmin, json,
    },
  });

  const _supa = require('../supabase').para(EMP);
  const supaCfg = (empresa) => _supa.cfg(empresa);
  supaReq = (empresa, metodo, pq, body) => _supa.req(empresa, metodo, pq, body);
  const supaCount = (empresa, filtro) => _supa.count(empresa, filtro);
  let _reparoAtivo = false;
  _histCache = {};
  DEFAULT_ALIQ_BK = Object.assign({}, C.ALIQ);
  const ALIQ_APURADOS = C.ALIQ_APURADOS.slice();
  const _cacaMg = require('./magalu-caca').criarCacaMagalu({
    empresa: EMP, magaluEmpresa: () => process.env[P + 'MAGALU_EMPRESA'] || EMP, aliqReserva: C.ALIQ_RESERVA,
    supaReq: (...a) => supaReq(...a), blingGet: (...a) => blingGet(...a), readJson: (...a) => readJson(...a), CACHE_DIR,
    DEFAULT_ALIQ_BK: () => DEFAULT_ALIQ_BK, magaluFreteSkuLer: () => magaluFreteSkuLer(), reparoAtivo: () => _reparoAtivo, histCache: () => _histCache,
  });
  const cacaMagalu = (...a) => _cacaMg.cacaMagalu(...a);
  const cacaMagaluCron = () => _cacaMg.cacaMagaluCron();
  _backfill = require('./backfill-estado').estado(EMP);
  _bfEmp = require('./backfill-empresa').criar({
    empresa: EMP, aliqReserva: C.ALIQ_RESERVA,
    pecas: {
      get blingGet() { return blingGet; }, get readJson() { return readJson; }, get CACHE_DIR() { return CACHE_DIR; },
      get DEFAULT_ALIQ_BK() { return DEFAULT_ALIQ_BK; }, get ehFlex() { return ehFlex; }, get LOJA_MKT() { return LOJA_MKT; },
      get escrowEmLote() { return escrowEmLote; }, get escrowDoPedido() { return escrowDoPedido; }, get magaluFreteSkuLer() { return magaluFreteSkuLer; },
      get custoEmpresa() { return _custoEmp; }, get mlBilling() { return _mlBilling; }, get cacaMagalu() { return _cacaMg; },
      get canario() { return _canario; }, get reparoAtivo() { return () => _reparoAtivo; },
    },
  });
  async function backfillVendas(de, ate) { return _bfEmp.backfillVendas(de, ate); }
  const _sitCancel = require('./situacoes-cancelamento').alvo(EMP);
  function garantirSitCancel(bg) { return require('./situacoes-cancelamento').garantirSitCancel(bg, EMP); }
  _mlBilling = require('./ml-billing').criarMlBillingDaEmpresa(EMP, { deps: () => ({ CACHE_DIR, CONFERIDOS_FILE, readJson, writeJson, fetch, path, supaReq }) });
  const _mlb = _mlBilling._mlb;
  async function mlBillingSync(...a) { return _mlBilling.mlBillingSync(...a); }
  const _mlcred = _mlBilling._mlcred;
  async function aplicarCreditosFlex(...a) { return _mlBilling.aplicarCreditosFlex(...a); }
  const _plano = require('./backfill-plano-empresa').criar({
    empresa: EMP, cacheDir: CACHE_DIR, json, lerChaveAdmin, validarSessao, ehAdmin, envPausa: P + 'PLANO_PAUSA_MS',
    rodarFatia: ({ de, ate }) => backfillVendas(de, ate), ocupado: () => !!(_backfill.rodando || _canario.rodando),
  });
  const _rotCusto = require('./rotinas-custo-empresa').criar({
    empresa: EMP,
    pecas: {
      get CACHE_DIR() { return CACHE_DIR; }, get CONFERIDOS_FILE() { return CONFERIDOS_FILE; }, get _histCache() { return _histCache; },
      get _limparSkuInfo() { return _limparSkuInfo; }, get blingGet() { return blingGet; }, get readJson() { return readJson; },
      get writeJson() { return writeJson; }, get resolverProdutoPorSku() { return resolverProdutoPorSku; }, get custoEmpresa() { return _custoEmp; },
    },
  });
  const { _cst, travaPesada, CUSTO_FILE_DIARIO, custoSyncTravado, custoRetryPendente, custoDiario, _cstDiario, _diaFechadoDoDisco } = _rotCusto;
  const _rotaDeParaSku = require('./rota-depara-sku').criarRotaDeParaSku({
    empresa: EMP, path, CACHE_DIR, json, readJson: (...a) => readJson(...a), validarSessao: (...a) => validarSessao(...a), ehAdmin: (...a) => ehAdmin(...a),
    lerDeParaSku: (...a) => lerDeParaSku(...a), gravarDeParaSku: (...a) => gravarDeParaSku(...a),
    resolverDeParaSku: (...a) => resolverDeParaSku(...a), sugerirDeParaSku: (...a) => sugerirDeParaSku(...a),
  });
  const _produtoAtivo = require('./produto-ativo').criar({ CACHE_DIR, readJson, writeJson, lerSkuInfoCache: () => _skuInfoCache, gravarSkuInfoCache: (v) => { _skuInfoCache = v; } });
  resolverProdutoPorSku = _produtoAtivo.resolverProdutoPorSku;
  _limparSkuInfo = _produtoAtivo._limparSkuInfo;

  let _rotasComunsEmp = null;
  function _rotasComuns(readBody) {
    if (!_rotasComunsEmp) _rotasComunsEmp = require('./rotas-comuns').criarRotasComuns({
      emailEmpresa: () => ({ SMTP_HOST, SMTP_PORT, EMAIL_USER, EMAIL_PASS, EMAIL_DEST }),
      ALIQ_PADRAO: DEFAULT_ALIQ_BK, ALIQ_APURADOS, lerHistCache: () => _histCache, reaplicarImposto: (m) => reaplicarImposto(m),
      _ctxCusto, comCustosManuais: (...a) => comCustosManuais(...a), resolverProdutoPorSku: (...a) => resolverProdutoPorSku(...a),
      lerSkuInfoCache: () => _skuInfoCache, gravarSkuInfoCache: (v) => { _skuInfoCache = v; },
      _cst, custoSyncTravado: (...a) => custoSyncTravado(...a), custoRetryPendente: () => custoRetryPendente(), travaPesada, _urlStatus, _cstDiario,
      _diaFechadoDoDisco: (...a) => _diaFechadoDoDisco(...a),
      /* as alíquotas DELA, como a Girassol e a GOOD passam as delas — e o mês fora da lista com a MESMA reserva que o backfill grava
         (Codex #1410: sem `aliqPadrao`, a tela herdava o último mês conhecido e mostrava imposto diferente do gravado) */
      htmlDashboard: () => require('./painel/empresas').painelDaEmpresa(ID, Object.assign({ defaultAliq: DEFAULT_ALIQ_BK, aliqPadrao: C.ALIQ_RESERVA },
        (opts && opts.registro) ? { registro: opts.registro } : {})),
      empresa: EMP,
      reaplicarCusto,
      ARQUIVO_DIR, CACHE_DIR, CONFERIDOS_FILE, ETIQ_FORMATO, JANELA_DIAS, MANIFEST_FILE, MLB_FILE, QZ_CERT, QZ_PRIVKEY, RESERVAS_FILE, RESGATES_FILE,
      SESS_COOKIE, SESS_TTL, SHOPEE_ENV_COOKIE, SHOPEE_SESSAO_FILE, SIT_ATENDIDO, SIT_DESPACHADOS, SIT_VERIFICADO, SYNC_ON, VERSAO, _detalheBling,
      _diaAntes, _hojeISO, _moverAtendidoDesandando, _shopeeHash, assinarSessao, backfillNFLocal, baixarDanfe, baixarXmlNF, bannerVolumeZpl, blingGet,
      carregarCatalogoDePara, cronDeveriaTerRodado, custoVigenteEm, dadosNFSimp, ehAdmin, ensureDir, enviarEmailDocs, etiquetaPdf, fetch,
      fundirEtiquetaComDanfe, gerarDanfeSimplificado, gerarDanfeSimplificadoZPL, getUltimoResumo, getUltimoSync, gravarVigencias, html, json,
      lerAdmins, lerChaveAdmin, lerCustosManuais, lerOperadores, lerReservas, lerVigencias, locCache, manifest, montarSeparacao, moverSituacao,
      nfDoPedido, readBody, readJson, registrarCustoVigente, resolverNomeSku, rodarCiclo, salvarManifest, shopeeKeepAlive, shopeeSessaoAtualiza,
      shopeeSessaoLer, souAdmin, validarSessao, writeJson, zplParaPdf,
      cicloMod: () => cicloMod, painelMarca: () => marca,
    });
    return _rotasComunsEmp;
  }

  function routes(readBody) {
    const _rotasOperacao = require('./rotas-operacao').criar(EMP, {
      readBody, tag: base.tag, marca,
      emailEmpresa: () => ({ SMTP_HOST, SMTP_PORT, EMAIL_USER, EMAIL_PASS }),   /* (22/12) o e-mail do WMS pro admin (galpao-aviso-admin) */
      json, readJson, writeJson, ensureDir, sleep, PAUSA_MS, VERSAO, CACHE_DIR,
      validarSessao, ehAdmin, lerAdmins, lerChaveAdmin,
      blingGet, blingWrite, lerReservas, locCache, localizacaoDeProduto, salvarLoc, montarSeparacao, montarSeparacaoPorPedido,
      lerIndiceEan, getIdxStatus, produtoDetalhe, detalhePedido, backfillNFLocal,
      mlSyncFees, shopeeKeepAlive, shopeeSessaoLer,
      moverSituacao, arquivarFinalizado, sincronizarConferidos, rodarCiclo,
      RESERVAS_FILE, LOC_LOG_FILE, CONFERIDOS_FILE, MANIFEST_FILE, SHOPEE_ENV_COOKIE, SIT_VERIFICADO, SYNC_ON,
      statusValores: _bf, statusDetalhes: _bfd, statusMlSync: _mls,
      fullJaDespachado,
      FULL_VAI_DESPACHADOS: !!SIT_DESPACHADOS,
    });
    const diag = diagMod.rotasDiagnostico({ VERSAO, validarSessao, supaCfg, readBody });
    const hist = rotasHistorico({ validarSessao, supaCfg, DEFAULT_ALIQ_BK, histCache: _histCache, magaluMedidaSku,
      aoPublicarSkusSemCusto: () => { try { custoSyncTravado(false, true).catch(() => {}); } catch (e) { /* a publicação não espera o custo */ } } });
    const pesca = rotasPescaria({ validarSessao, supaCfg, supaReq, pescarDadosML });
    const canario = rotasCanario({ VERSAO, validarSessao });
    const limpeza = rotasLimpeza({ validarSessao });
    const shopee = rotasShopee({ validarSessao });
    const _cabeca = require('./cabeca-routes').criar(EMP, {
      json, lerChaveAdmin, blingGet, validarSessao, ehAdmin, manifest, lerConferidos: () => readJson(CONFERIDOS_FILE, {}),
      uiBuild: require('./versao-checkout').painel(), rotasCatalogo: _rotasCatalogo, rotasOperacao: _rotasOperacao,
    });
    const FOTO_V = 6;
    const _rotaBackfillStatus = require('./rota-backfill-status').criar({ empresa: EMP, plano: _plano, json, lerChaveAdmin, validarSessao, ehAdmin });
    const _lote = require('./rotas-lote').daEmpresa(EMP, { readBody, base, nf: nfMod });
    const _rotas = require('./rotas-empresa').criar(EMP, {
      cabeca: _cabeca,
      comuns: (req, res, urlObj, method, p) => _rotasComuns(readBody).handle(req, res, p, method, urlObj),
      lote: (req, res, urlObj, method, p) => _lote.handle(req, res, p, method, urlObj),
      planoAno: (req, res, urlObj, method, p) => _plano.rotaAno(req, res, urlObj, method, p),
      plano: (req, res, urlObj, method, p) => _plano.rota(req, res, urlObj, method, p),
      pwa: _rotasPwa && ((req, res, urlObj, method, p) => _rotasPwa(req, res, p, method)),
      canEmp: (req, res, urlObj, method, p) => _canEmp.rotas({ json, validarSessao, ehAdmin, lerChaveAdmin })(req, res, urlObj, method, p),
      backfillStatus: _rotaBackfillStatus,
      shopeeSessao: require('./rotas-shopee-sessao').criar({ empresa: EMP, VERSAO, CACHE_DIR, json, lerChaveAdmin, validarSessao, ehAdmin, readBody,
        readJson, writeJson, ensureDir, fetch, sessao: _shopeeSessao, SHOPEE_ENV_COOKIE }),
      proprias: [],
      deParaSku: (req, res, urlObj, method, p) => _rotaDeParaSku(req, res, urlObj, method, p),
      hist: (req, res, urlObj) => hist(req, res, urlObj),
      pesca: (req, res, urlObj) => pesca(req, res, urlObj),
      canario: (req, res, urlObj) => canario(req, res, urlObj),
      limpeza: (req, res, urlObj) => limpeza(req, res, urlObj),
      noturna: (req, res, urlObj) => _noturna.rotas(req, res, urlObj),
      shopee: (req, res, urlObj) => shopee(req, res, urlObj),
      diag: (req, res, urlObj) => diag(req, res, urlObj),
      painel: { montar: () => {
        const _f = require('./fabrica-rotas-painel').criarRotasPainel({
          empresa: EMP,
          pecas: { skuEanCache, baixarEtiquetaPDF, MANIFEST_FILE, salvarManifest, ensureDir, nfDoPedido,
            _reparoAtivo: { get: () => _reparoAtivo, set: (v) => { _reparoAtivo = v; } }, configFreteMagalu: true, _inferCanal, sleep, PAUSA_MS, dataISO,
            get mlTokenManager() { return fiscais.mlTokenManager; }, garantirTokenML: (...a) => fiscais.mlTokenManager.garantirTokenML(...a),
            _canario, json, lerChaveAdmin, validarSessao, readJson, writeJson, CACHE_DIR,
            fsx: fs, pathx: path, readBody, estadoRotinas: _estadoRotinas,
            blingWrite, ehAdmin, travaPesada, _urlStatus, LOJA_MKT, CONFERIDOS_FILE, blingGet,
            get skuInfoCache() { return _skuInfoCache; },
            reaplicarImposto, estadoReapCusto, varrerCancelados, varrerFornecedores, estadoVarrerForn, estadoCancelados,
            SIT_DESPACHADOS, serieDaNFdoPedido, UNS_EMISSAO_PROPRIA_CASA, unsFullEfetivas, primeiraImagem, detalhePedido,
            CUSTO_FILE_DIARIO, FOTO_V, MLB_FILE, _backfill, _histCache, _mgc: _cacaMg.estado(), _mlb, _mlcred, aplicarCreditosFlex, backfillVendas,
            cacaMagalu, completarTarifaTikTok, custoDiario, mlBillingSync, reaplicarCusto, supaCfg, supaCount, supaReq, vendasSync,
            sitCancel: () => _sitCancel,
            envPrefixo: P },
        });
        console.log('[' + TAG + '] rotas compartilhadas do painel montadas');
        return (req, res, urlObj, method, p) => _f(req, res, p, method, urlObj);
      } },
    });
    const handle = _rotas.handle; handle.passos = _rotas.passos;
    return handle;
  }

  const bootstrap = require('./agendador').criarAgendador({
    empresa: EMP, minutoCustoDiario: 0, plano: _plano,
    mlSyncFees: (...a) => mlSyncFees(...a), custoSync: (...a) => custoSyncTravado(...a), custoDiario: (...a) => custoDiario(...a),
    varrerCancelados: (...a) => varrerCancelados(...a), mlBillingSync: (...a) => mlBillingSync(...a), vendasSync: (...a) => vendasSync(...a),
    rodarCiclo: (...a) => rodarCiclo(...a), getUltimoResumo: () => getUltimoResumo(), log: console.log,
    aoIniciar: () => {
      ensureDir(CACHE_DIR);
      console.log('[' + TAG + '] ' + VERSAO + ' ativo — ATENDIDO=' + SIT_ATENDIDO + ', janela=' + JANELA_DIAS + 'd, cron="' + CRON_EXPR + '", formato=' + ETIQ_FORMATO + ' (montado pelo contrato)');
    },
  });

  return {
    id: MODULO,
    nome: C.nome + ' Checkout Offline',
    rotinas: { backupCache: () => rodarCiclo('cron'), backfillNF: () => backfillNFLocal(45), mlSyncFees: () => mlSyncFees(14), shopeeKeepAlive: () => shopeeKeepAlive(),
      noturna: () => _noturna.rotinaNoturna('cron'), cacaMagalu: () => cacaMagaluCron(), cacaMagaluProvisorios: () => _cacaMg.cacaMagaluProvisorios(),
             vigiaVendas: () => require('./vigia-vendas').daEmpresa({ empresa: EMP, supaReq: (...a) => supaReq(...a), CACHE_DIR, limparCache: () => { for (const k of Object.keys(_histCache)) delete _histCache[k]; } }).rodar({ consertar: true }) },
    routes,
    crons: { backupCache: CRON_EXPR, backfillNF: '15 4 * * *', mlSyncFees: '40 4 * * *', shopeeKeepAlive: '30 */3 * * *', noturna: C.madrugada,
      cacaMagalu: '35 * * * *', cacaMagaluProvisorios: '0 3 * * *', vigiaVendas: '50 6 * * *' },
    bootstrap,
  };
}

module.exports = { montarCheckoutEmpresa, conferirConfiguracao, cacheDirDe };
