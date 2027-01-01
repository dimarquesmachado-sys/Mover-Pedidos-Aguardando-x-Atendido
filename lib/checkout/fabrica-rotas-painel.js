/* ════════════════════════════════════════════════════════════════════════════
   FÁBRICA DE ROTAS DO PAINEL — código ÚNICO, empresa como PARÂMETRO (02/10).

   O dono: "tem q ser multiempresa, pra outro CNPJ ser ligado mais facilmente"; e, olhando o
   painel da GOOD ao lado do da Girassol: "falta botões, cards, um monte de coisa".

   Medido: a GOOD tem 985 linhas de dashboard contra 4.254 da AMB, e 18 rotas do backend não
   existem nela. Mas o achado que decidiu o desenho é outro — essas rotas são IDÊNTICAS entre
   AMB e Girassol: `/completar-detalhes` e `/config-frete-magalu` não diferem em UMA LINHA.
   É o mesmo código escrito duas vezes, que viraria três ao portar e quatro no próximo CNPJ.

   Por isso NÃO copiei o painel da AMB pra GOOD. Esta é a continuação da Fase 2 do
   `docs/plano-multiloja-passos.md`, que fez o mesmo com o módulo fiscal e tirou as pastas de
   ~2.200 para 197 linhas.

   ⚠️ A PRIMEIRA TENTATIVA FALHOU e vale registrar: as rotas carregam 13 dependências do
   arquivo da empresa, e duas eram ESTADO VIVO (`_cst`, `_vsy`). O eslint acusou 37 no-undef e
   eu desfiz. O estado saiu primeiro (lib/checkout/estado-rotinas.js, #556) — é o que tornou
   esta fábrica possível.

   Tudo que é da empresa ENTRA POR INJEÇÃO. Nada de `require` relativo aqui: este arquivo mora
   em lib/ e a peça mora na pasta da empresa — foi esse erro que deixou quatro rotas de debug
   quebradas nas três (#544).
   ════════════════════════════════════════════════════════════════════════════ */

'use strict';

/* as rotas que as peças da fila (canário da empresa, rotas comuns) atendem antes da fábrica — ver o uso, em `PROPRIAS` */
const ROTAS_DAS_PECAS = Object.freeze(['canario-marketplaces', 'custo-historico', 'custo-sync', 'magalu-cancelados', 'reaplicar-status', 'tiktok-custo-devolucoes']);

function criarRotasPainel(cfg) {
  for (const nome of ['empresa', 'pecas']) {
    if (!cfg || cfg[nome] == null) throw new Error('lib/checkout/fabrica-rotas-painel: falta ' + nome);
  }
  const EMPRESA = cfg.empresa;
  /* 17/11 (montarCheckout, passo 23): o prefixo e o nome de exibição saem do contrato da empresa (lib/checkout/config-empresa)
     — cada arquivo de entrada os escrevia à mão; quem passar o seu (um teste, uma empresa fora do contrato) fica com ele */
  const _contrato = (() => { try { return require('./config-empresa').configCheckout(EMPRESA); } catch (e) { return null; } })();
  const PREFIXO = cfg.prefixo != null ? cfg.prefixo : (_contrato ? '/' + _contrato.modulo : null);
  if (PREFIXO == null) throw new Error('lib/checkout/fabrica-rotas-painel: falta prefixo (empresa fora do contrato: ' + EMPRESA + ')');

  /* obrigatórias: peça faltando derruba no BOOT, não na primeira chamada em produção — a
     lição do `pecas: {}` que passou batido na fábrica fiscal */
  /* 02/10 — O CODEX ESTAVA CERTO E EU ERRADO, e vale registrar porque quase afrouxei a trava.
     Eu tinha encolhido esta lista pra GOOD conseguir montar — ela não tem `vendasSync`,
     `_cstDiario` e companhia. Mas a regra do #568 é melhor: TODA peça que uma rota
     desreferencia SEM GUARDA é obrigatória, senão o estouro só muda de lugar (do boot pra
     primeira chamada, em produção).
     O conserto certo não é afrouxar a lista: é a ROTA conferir antes de usar. As que dependem
     de peça que nem toda empresa tem já fazem isso (`semPeca`), e as duas que faltavam
     (`/magalu-cancelados` e `/tiktok-custo-devolucoes`, que usavam `ehAdmin` solto) passaram a
     fazer. Assim a GOOD monta, e ninguém estoura.
     18/11 (passo 25): os handlers do /custo-sync, /custo-historico, /magalu-cancelados, /tiktok-custo-devolucoes e
     /canario-marketplaces saíram daqui (são das peças — `ROTAS_DAS_PECAS`), e com eles as peças que só eles usavam:
     `custoSyncTravado` (era obrigatória), `_cstDiario`, `_diaFechadoDoDisco`, `responderCusto` e `conferirMarketplaces`. */
  for (const p of ['json', 'lerChaveAdmin', 'validarSessao', 'readJson', 'writeJson',
                   'CACHE_DIR', 'fsx', 'pathx',
                   /* Codex #569: usadas direto em rotas SEM guarda (estadoRotinas na própria
                      construção) e que a GOOD já injeta — obrigatórias, não opcionais */
                   'estadoRotinas', 'ehAdmin', 'readBody', 'travaPesada',
                   '_urlStatus', 'LOJA_MKT', 'CONFERIDOS_FILE']) {
    if (cfg.pecas[p] == null) throw new Error('lib/checkout/fabrica-rotas-painel (' + EMPRESA + '): falta a peça ' + p);
  }
  const { json, lerChaveAdmin, validarSessao, readJson, writeJson,
          CACHE_DIR, fsx, pathx, blingGet, vendasSync, readBody, ehAdmin,
          travaPesada, estadoRotinas,
          /* 02/10 — as últimas 6 que o eslint acusou depois que o estado saiu (#556). São do
             arquivo da empresa: caminho do conferidos, loja do marketplace, o inferidor de
             canal, o leitor do dia fechado e o estado do custo diário. Todas INJETADAS, nunca
             por require relativo — o erro que deixou 4 rotas de debug quebradas (#544). */
          _urlStatus, _inferCanal,
          LOJA_MKT, CONFERIDOS_FILE,
          /* bloco 2 (02/10) — AS TRÊS COISAS QUE FAZEM A ROTA SER DA EMPRESA DE VERDADE, e não
             só no nome. Tentei levar estas rotas sem elas e o teste pegou: dentro havia
             `empresa=eq.amb` na consulta ao banco, o token da AMB importado por require direto,
             e envs com prefixo `AMBBKP_`. A GOOD teria mostrado DADOS DA AMB — pior que não ter
             a rota. Agora os três entram por parâmetro. */
          garantirTokenML, mlTokenManager, envPrefixo,
          primeiraImagem, FOTO_V, supaReq, supaCfg, skuEanCache,
          /* bloco 3 (02/10): o que é da EMPRESA — rotinas e estado dela. Opcionais, com guarda
             na rota, como todo o resto. */
          _mlb, _backfill, _canario, varrerCancelados, reaplicarCusto, mlBillingSync,   /* 08/11: _canario (a trava do canário no /backfill, da Girassol) */
          reaplicarImposto, dataISO, custoDiario, estadoReapCusto, CUSTO_FILE_DIARIO,
          _rotaDeParaSku,
          /* bloco 4 (02/10): estado e rotinas da empresa. Opcionais, com guarda na rota. */
          _mlcred, _mgc, supaCount, estadoVarrerForn, _histCache, SIT_DESPACHADOS, sleep,
          _reparoAtivo, PAUSA_MS, varrerFornecedores, MLB_FILE, unsFullEfetivas,
          serieDaNFdoPedido, detalhePedido,
          UNS_EMISSAO_PROPRIA_CASA, aplicarCreditosFlex, backfillVendas, cacaMagalu,
          completarTarifaTikTok,
          /* Codex #573: os status de ml-billing e varrer-cancelados. `_sitCancel` é `let`
             reatribuído no arquivo da empresa, por isso entra como FUNÇÃO (`sitCancel`). */
          estadoCancelados, sitCancel, nfDoPedido   /* 10/11: /buscar-pedido */, baixarEtiquetaPDF, MANIFEST_FILE, salvarManifest, ensureDir   /* 11/11: /etiqueta-diag */ } = cfg.pecas;

  /* ⚠️ ESTAS VÊM DE lib/custo.js E NÃO SÃO INJETADAS, mas as de leitura/gravação pedem o contexto
     da empresa como 1º argumento. Codex #573: chamá-las cruas tratava o SKU como `ctx` —
     `/custo-historico` dizia "sem SKU" e `/custos-manuais` lia mapa vazio e estourava ao gravar.
     Aqui amarro ao contexto DESTA empresa, igual ao que cada arquivo de empresa faz.
     `skuInfoCache` vai por getter (a lib limpa o cache quando o custo muda) e é opcional. */
  const _custoLib = require('../custo');
  const _ctxCusto = { CACHE_DIR, path: pathx, fs: fsx, readJson, writeJson, blingGet,
                      get skuInfoCache() { return cfg.pecas.skuInfoCache != null ? cfg.pecas.skuInfoCache : null; } };
  const lerVigencias          = ()            => _custoLib.lerVigencias(_ctxCusto);
  const gravarVigencias       = (o)           => _custoLib.gravarVigencias(_ctxCusto, o);
  const custoVigenteEm        = (sku, data)   => _custoLib.custoVigenteEm(_ctxCusto, sku, data);
  const lerCustosManuais      = ()            => _custoLib.lerCustosManuais(_ctxCusto);
  const gravarCustosManuais   = (o)           => _custoLib.gravarCustosManuais(_ctxCusto, o);
  const resolverNomeSku       = (d)           => _custoLib.resolverNomeSku(_ctxCusto, d);
  const registrarCustoVigente = (sku, v, org) => _custoLib.registrarCustoVigente(_ctxCusto, sku, v, org);
  const { _hojeISO, telaCustosManuais, parsearCustosColados, _diaAntes } = _custoLib;   /* não pedem contexto */
  /* nome de exibição (título da tela de custo manual): injetável, senão o id em maiúsculas */
  const NOME_EMPRESA = cfg.nomeEmpresa || (_contrato && _contrato.nomeEmpresa) || String(EMPRESA).toUpperCase();

  /* as envs da empresa: AMBBKP_X na AMB, GOODBKP_X na GOOD, GIRABKP_X na Girassol. Sem
     prefixo configurado, não inventa: devolve vazio e a rota cai no seu próprio padrão. */
  const _env = (nome) => (envPrefixo ? process.env[envPrefixo + nome] : undefined);
  const path = pathx;   /* o corpo extraído usa `path`; aqui ele chega como `pathx` */
  const fs = fsx;       /* idem para `fs` */
  const DIR = CACHE_DIR;
  const _cst = estadoRotinas.custo;
  const _vsy = estadoRotinas.vendas;
  if (!_cst || !_vsy) throw new Error('lib/checkout/fabrica-rotas-painel (' + EMPRESA + '): estadoRotinas precisa de custo e vendas');
  /* seller do Magalu: injetável; senão o lookup configurável do repo (<EMPRESA>_MAGALU_SELLER),
     nunca um mapa fixo de empresas aqui dentro */
  const sellerEsperado = String(cfg.pecas.sellerMagalu || require('../empresas').sellerMagalu(EMPRESA)).toLowerCase();

  /* opcionais: a GOOD ainda não expõe `vendasSync`/`blingGet` aqui. Em vez de fingir que toda
     empresa tem tudo, a rota recusa EXPLICANDO — assim ela ganha hoje o que dá, e o resto
     entra quando a peça existir, sem mudar nada aqui. É o critério de união do plano:
     capacidade que existe numa empresa é portada, nunca fingida. */
  /* 18/11 (norte C, `montarCheckout`, passo 24): as rotas que as PEÇAS da fila atendem antes da fábrica — o canário da
     empresa (lib/checkout/canario-empresa) e as rotas comuns (lib/checkout/rotas-comuns) —, nas três. Cada arquivo de
     entrada escrevia esta lista à mão em `rotasProprias` (a AMB com `reaplicar-status`, que as rotas comuns atendem nas
     três). A lista é da fábrica × peças, não da empresa: fica aqui, uma vez. A fábrica cede a vez nelas (os handlers que
     ela ainda tem pra essas rotas não respondem); `cfg.rotasProprias` segue valendo pra quem tiver rota só sua. */
  const PROPRIAS = new Set(ROTAS_DAS_PECAS.concat(cfg.rotasProprias || []));
  const semPeca = (res, peca) => { json(res, 200, { ok: false, empresa: EMPRESA,
    erro: 'esta empresa ainda não expõe `' + peca + '` ao painel' }); return true; };
  /* 20/10: a rota das fotos é peça única (lib/checkout/rotas-painel-produto-fotos) — as peças lidas na hora da chamada */
  const _rotaFotos = require('./rotas-painel-produto-fotos').criarRotaProdutoFotos({ PREFIXO, json, validarSessao, semPeca, FOTO_V,
    deps: () => ({ CACHE_DIR, blingGet, primeiraImagem, readJson, writeJson }) });

  /* 02/10 — as rotas de ML moram em lib/checkout/rotas-painel-ml.js (a fábrica passou de 2.700
     linhas e o teto da casa é 3.000). Mesmo contrato: a fatia recebe o MESMO contexto, não
     importa nada da pasta da empresa, e devolve `true` quando tratou. */
  const _rotasML = require('./rotas-painel-ml').criarRotasML({
    EMPRESA, PREFIXO, json, lerChaveAdmin, validarSessao, readJson, writeJson, CACHE_DIR, fsx, pathx, semPeca, _env, PROPRIAS, MLB_FILE, _mlb, _mlcred, aplicarCreditosFlex, blingGet, ehAdmin, garantirTokenML, mlBillingSync, supaCfg, supaReq, NOME_EMPRESA, mlTokenManager
  });

  /* 25/12/2026 — a margem de contribuição de um produto num preço (o passo 3 da calculadora da Esteira): só leitura, só admin */
  const _rotaMargemProduto = require('./rotas-margem-produto').criar({ EMPRESA, PREFIXO, json, lerChaveAdmin, validarSessao,
    deps: () => ({ CACHE_DIR, garantirTokenML, custoVigenteEm, ehAdmin, readJson, blingGet, comCustosManuais: (m) => _custoLib.comCustosManuais(_ctxCusto, m) }) });

  /* 25/12/2026 — a apuração do Despacho no Prazo do Magalu (o desconto do frete no mês), que a Toolbox lê na página da reputação; só admin */
  const _rotaMagaluApuracao = require('./rotas-magalu-apuracao').criar({ EMPRESA, PREFIXO, json, lerChaveAdmin, validarSessao, deps: () => ({ CACHE_DIR, readJson, writeJson, readBody, ehAdmin }) });

  /* 28/12/2026 — como está cada anúncio no Mercado Livre, pra Esteira mudar o preço pela grade: só leitura, só admin */
  const _rotaAnunciosPreco = require('./rotas-ml-anuncios-preco').criar({ EMPRESA, PREFIXO, json, lerChaveAdmin, validarSessao, deps: () => ({ garantirTokenML, ehAdmin, CACHE_DIR }) });   /* CACHE_DIR: o preenchido que ficou salvo e o que a casa já anunciou (a categoria sugerida) */
  /* 29/12/2026 — a Esteira cadastra o anúncio do Mercado Livre sem planilha: rascunho no Bling, confere, publica; só admin */
  const _rotaAnuncioCadastro = require('./rotas-ml-anuncio-cadastro').criar({ EMPRESA, PREFIXO, json, lerChaveAdmin, validarSessao, deps: () => ({ garantirTokenML, readBody, ehAdmin, CACHE_DIR }) });   /* CACHE_DIR: onde fica guardado o que foi pedido em cada rascunho */

  /* 28/12/2026 — o TikTok só aceita 9 fotos: a Esteira tira as outras antes de exportar e devolve logo depois; só admin */
  const _rotaFotosTikTok = require('./rotas-fotos-tiktok').criar({ EMPRESA, PREFIXO, json, lerChaveAdmin, validarSessao, deps: () => ({ CACHE_DIR, readBody, ehAdmin }) });

  let _rotaBackfillPeriodo = null;   /* 17/11 (passo 22): montada na 1ª chamada, com as peças do backfill da empresa */
  let _rotaNfAntigas = null;         /* 20/11: as notas recusadas pendentes de cancelar/devolver — montada na 1ª chamada */
  let _rotaCancTratar = null;        /* 26/11: o cancelado antes da postagem (avisar, preparar a devolução, mover pra Cancelado) — montada na 1ª chamada */
  /* 28/11: onde existe o app de Expedição (envs EXPEDICAO_URL_<EMPRESA> + EXPEDICAO_KEY_<EMPRESA>), ele diz se o pacote saiu.
     UMA peça pra rota e pra vigia dos cancelados (a guarda de 2 min é dela). Sem as envs: null, e nada muda. */
  const _expedicaoCanc = require('./expedicao-consulta').criar({ url: process.env['EXPEDICAO_URL_' + String(EMPRESA).toUpperCase()], chave: process.env['EXPEDICAO_KEY_' + String(EMPRESA).toUpperCase()] });
  /* 26/12/2026 — a saída do galpão foi bipada na Expedição? A linha do admin no checkout e no dashboard */
  const _rotaExpedicaoSaida = require('./rotas-expedicao-saida').criar({ EMPRESA, PREFIXO, json, lerChaveAdmin, validarSessao, expedicao: _expedicaoCanc,
    temExpedicao: () => require('./config-empresa').configCheckout(EMPRESA).expedicao,
    deps: () => ({ ehAdmin, CACHE_DIR, readBody, lerConferidos: () => readJson(CONFERIDOS_FILE, {}), lerTratados: () => require('./rota-cancelados-tratar').idsTratados(CACHE_DIR) }) });
  /* 28/12/2026 — o envio da Shopee travou? (o pedido que o serviço da Shopee segurou, a lista fora do ar, o login): a faixa do admin, nas duas telas */
  const _rotaShopeeEnvio = require('./rotas-shopee-envio').criar({ EMPRESA, PREFIXO, json, lerChaveAdmin, validarSessao, deps: () => ({ ehAdmin, CACHE_DIR, readBody }) });
  let _rotaCancBling = null;         /* 27/11: o pedido que o Bling já cancelou com a NF ainda valendo (vigia + lista) — montada na 1ª chamada */
  let _rotaPlanoFoto = null;         /* 20/11: a foto do produto pra planilha do Plano de Compra — montada na 1ª chamada */
  let _rotaNfConserto = null;        /* 18/11: o ensaio do conserto da NF recusada pelo ML por endereço — montada na 1ª chamada */
  /* 24/11 — o "a caminho" (Pedidos de Compra em aberto no Bling) lido UMA vez e guardado por pouco tempo: o Plano de
     Compra recalcula a cada mexida nos controles, e cada leitura custa 1 chamada + 1 por pedido aberto (a cota do Bling
     é da conta). Resultado bom vale 10 min; falha vale 1 min (não martela o Bling que está recusando). Pedidos ao
     mesmo tempo dividem a mesma leitura. `forcar` (o `?caminho=novo`) lê de novo. */
  const _CAMINHO_OK_MS = 10 * 60 * 1000, _CAMINHO_FALHA_MS = 60 * 1000;
  let _caminhoGuardado = null, _caminhoEmVoo = null, _caminhoGer = 0;
  /* Pedido criado: derruba o guardado E solta a leitura em voo (ela começou antes do pedido e não pode virar o guardado). */
  function _caminhoInvalidar() { _caminhoGer++; _caminhoGuardado = null; _caminhoEmVoo = null; }
  function _aCaminho(forcar, hoje) {
    const t = Date.now();
    const g = _caminhoGuardado;
    if (!forcar && g && g.hoje === hoje && (t - g.ts) < (g.val.ok ? _CAMINHO_OK_MS : _CAMINHO_FALHA_MS)) return Promise.resolve(g.val);
    if (_caminhoEmVoo) return _caminhoEmVoo;
    const ger = _caminhoGer;
    const p = require('./compras-a-caminho').lerACaminho(blingGet, { hoje })
      .then((v) => v, () => ({ ok: false, motivo: 'erro ao ler os pedidos de compra' }))
      .then((v) => {
        const val = Object.assign({}, v, { lido_em: new Date().toISOString() });
        if (ger === _caminhoGer) { _caminhoGuardado = { ts: Date.now(), hoje, val }; if (_caminhoEmVoo === p) _caminhoEmVoo = null; }
        return val;
      });
    _caminhoEmVoo = p;
    return p;
  }

  /* 26/11 — a peça que lança o Pedido de Compra (uma por empresa: guarda a lista de fornecedores e as chaves de envio).
     O cadastro (SKU → id do produto) e o custo são os MESMOS arquivos que o Plano de Compra lê; pedido criado derruba
     a leitura guardada do "a caminho", pra o plano já descontar o pedido novo. */
  let _lancarPeca = null;
  function _comprasLancar() {
    if (!_lancarPeca) {
      _lancarPeca = require('./compras-lancar').criar({ blingGet, blingWrite: cfg.pecas.blingWrite,
        cadastro: () => readJson(pathx.join(CACHE_DIR, '_prod_compra.json'), {}),
        custos: () => readJson(pathx.join(CACHE_DIR, '_custos.json'), {}),
        arquivo: pathx.join(CACHE_DIR, '_compras_enviadas.json'),   /* 26/12 (Codex A118): o reinício não esquece o que já foi criado */
        aoCriar: _caminhoInvalidar });
    }
    return _lancarPeca;
  }

  return async function rotasPainel(req, res, p, method, urlObj) {
    /* Codex #586: `rotasProprias` vale para TODA rota declarada, não só o custo-sync — a empresa que
       tem a sua fica com ela e a fábrica cede a vez (devolve false) antes de qualquer handler.
       Sem isso a fábrica interceptava rotas da AMB (ex.: plano-compra sem `primeiraImagem`). */
    if (PROPRIAS.size && typeof p === 'string' && p.startsWith(PREFIXO + '/') && PROPRIAS.has(p.slice(PREFIXO.length + 1))) return false;

    /* 02/10 — o Plano de Compra como script compartilhado (lib/checkout/painel-plano-compra).
       A tela de cada empresa abre o espaço `<div id="planoCompraAqui">` e inclui este script;
       a seção vem inteira, com a empresa já embutida. Um arquivo só pras três. */
    /* 02/10 — ferramentas de custo (de-para de SKU + atalho pros custos manuais), mesma forma
       do plano de compra: peça compartilhada, empresa como parâmetro. */
    /* 04/10 — devoluções do ML no painel, mesma forma das outras peças compartilhadas */
    /* 05/10 — como o mês deve fechar (projeção pelo ritmo até hoje) */
    if (method === 'GET' && p === (PREFIXO + '/js/projecao-mes.js')) {
      let _pm;
      try { _pm = require('./painel-projecao-mes').scriptDaProjecaoMes(PREFIXO); }
      catch (e) { _pm = '/* projecao-mes indisponível: ' + String(e.message || e).slice(0, 120) + ' */'; }
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-cache' });
      res.end(_pm);
      return true;
    }

    /* 14/11 — chat de análise: o botão "Perguntar ao Claude" do dashboard (lib/checkout/painel-chat-analise). Aqui vai só
       o script da tela; quem responde as perguntas é a rota <prefixo>/chat-analise (lib/checkout/chat-analise, montada
       na peça do histórico). */
    if (method === 'GET' && p === (PREFIXO + '/js/chat-analise.js')) {
      let _ca;
      try { _ca = require('./painel-chat-analise').scriptDoChatAnalise(PREFIXO); }
      catch (e) { _ca = '/* chat-analise indisponível: ' + String(e.message || e).slice(0, 120) + ' */'; }
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-cache' });
      res.end(_ca);
      return true;
    }

    /* 05/10 — completar pedidos pela nota (leitura local, sem API) */
    if (method === 'GET' && p === (PREFIXO + '/js/nf-local.js')) {
      let _nf;
      try { _nf = require('./painel-nf-local').scriptDaNfLocal(PREFIXO); }
      catch (e) { _nf = '/* nf-local indisponível: ' + String(e.message || e).slice(0, 120) + ' */'; }
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-cache' });
      res.end(_nf);
      return true;
    }

    /* 05/10 — previsão de vendas por produto (o que comprar e quanto) */
    if (method === 'GET' && p === (PREFIXO + '/js/previsao-vendas.js')) {
      let _pv;
      try {
        /* ⚠️ a base padrão é POR EMPRESA: a AMB usa 180 (sazonalidade de compra), a GOOD nasceu
           com 90 e ninguém pediu pra mudar. Nivelar por cima vale pra RECURSO, não pra apagar
           uma escolha que a loja já tinha. Empresa nova cai no padrão da peça (180). */
        /* ⚠️ o mapa é por NOME CURTO da empresa, não pelo prefixo inteiro: um mapa com
           '/amb-checkout-offline' e '/good-checkout-offline' escritos aqui acabava dentro do
           script gerado para TODAS, e o teste `fabrica-rotas-painel` acusou — script da GOOD
           carregando o prefixo da AMB é exatamente como uma loja passa a chamar a rota da outra. */
        /* ⚠️ Codex #639 (P2): a empresa vem de `EMPRESA`, NÃO do prefixo da rota. Derivar do
           caminho perde a identidade quando a empresa é montada sob alias ou prefixo versionado
           (o contrato da fábrica é exercitado com `empresa:'good', prefixo:'/g'`), e aí a loja
           cairia no padrão de outra em silêncio — o mesmo bug que este PR conserta, por outra porta.

           ⚠️ E a regra é escrita pela EXCEÇÃO (só a GOOD usa 90; as demais, 180) em vez de um mapa
           com os nomes: o `teste-fabrica-rotas-painel` proíbe nome de empresa chumbado aqui, e com
           razão — nome de loja no código da fábrica é como uma passa a ler o dado da outra.
           Empresa nova entra nos 180 sem precisar editar esta linha. */
        /* ⚠️ Codex #639 (P2): quem manda é o CONTRATO da empresa, não o nome dela. A GOOD já
           declara `basePrevisao: 90` no próprio contrato, e esta linha ignorava e decidia por
           `startsWith('good')` — o que (a) fazia uma empresa nova com `basePrevisao: 90` receber
           180 calado, e (b) era nome de loja chumbado na fábrica, justamente o que o
           `teste-fabrica-rotas-painel` proíbe, pelo mesmo motivo de sempre: é assim que uma loja
           passa a se comportar como outra.
           Agora: contrato manda; sem contrato, 180 (que é o valor de AMB e Girassol). */
        /* o contrato declara no nível raiz: `criarRotasPainel({ empresa, prefixo, basePrevisao })` */
        const _bpContrato = Number(cfg.basePrevisao);
        const _basePadrao = (isFinite(_bpContrato) && _bpContrato >= 15 && _bpContrato <= 730)
          ? Math.round(_bpContrato) : 180;
        _pv = require('./painel-previsao-vendas').scriptDaPrevisao(PREFIXO, { basePadrao: _basePadrao });
      }
      catch (e) { _pv = '/* previsao-vendas indisponível: ' + String(e.message || e).slice(0, 120) + ' */'; }
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-cache' });
      res.end(_pv);
      return true;
    }

    /* 04/10 — ficha do produto (histórico de custo por SKU) */
    if (method === 'GET' && p === (PREFIXO + '/js/ficha-produto.js')) {
      let _fp;
      try { _fp = require('./painel-ficha-produto').scriptDaFicha(PREFIXO); }
      catch (e) { _fp = '/* ficha-produto indisponível: ' + String(e.message || e).slice(0, 120) + ' */'; }
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-cache' });
      res.end(_fp);
      return true;
    }

    /* 04/10 — financeiro do ML (despesas por categoria + fatura no cartão) */
    if (method === 'GET' && p === (PREFIXO + '/js/ml-financeiro.js')) {
      let _mf;
      try { _mf = require('./painel-ml-financeiro').scriptDoMlFinanceiro(PREFIXO); }
      catch (e) { _mf = '/* ml-financeiro indisponível: ' + String(e.message || e).slice(0, 120) + ' */'; }
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-cache' });
      res.end(_mf);
      return true;
    }

    /* 04/10 — manutenção do histórico (custo, imposto, detalhes), peça compartilhada */
    if (method === 'GET' && p === (PREFIXO + '/js/manutencao.js')) {
      let _mt;
      try { _mt = require('./painel-manutencao').scriptDaManutencao(PREFIXO); }
      catch (e) { _mt = '/* manutencao indisponível: ' + String(e.message || e).slice(0, 120) + ' */'; }
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-cache' });
      res.end(_mt);
      return true;
    }

    if (method === 'GET' && p === (PREFIXO + '/js/devolucoes-ml.js')) {
      let _dv;
      try { _dv = require('./painel-devolucoes-ml').scriptDasDevolucoes(PREFIXO); }
      catch (e) { _dv = '/* devolucoes-ml indisponível: ' + String(e.message || e).slice(0, 120) + ' */'; }
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-cache' });
      res.end(_dv);
      return true;
    }

    if (method === 'GET' && p === (PREFIXO + '/js/ferramentas-custo.js')) {
      let _fc;
      try { _fc = require('./painel-ferramentas-custo').scriptDeCusto(PREFIXO); }
      catch (e) { _fc = '/* ferramentas-custo indisponível: ' + String(e.message || e).slice(0, 120) + ' */'; }
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-cache' });
      res.end(_fc);
      return true;
    }

    /* ⚠️ só pra quem TEM a seção de despesas da Shopee. A GOOD não tem — e o teste
       `teste-painel-good-ponta-a-ponta` cobra exatamente isso: fábrica servindo peça que a tela
       não inclui é rota órfã, e o dono descobriria só quando alguém procurasse a seção. */
    /* 28/10: a GOOD GANHOU a seção (o módulo da Shopee, #751) — a tela única dela injeta o script; sem servir aqui, a
       seção da Shopee da GOOD ficava em "não consegui carregar a seção da Shopee" (o ponta-a-ponta da tela única pegou) */
    if (method === 'GET' && p === (PREFIXO + '/js/despesas-shopee.js')) {
      /* ⚠️ a MESMA função que o teste compara com a tela (docs/duplicacao-telas-medida.md). Serve o
         texto dela pro navegador em vez de uma segunda copia — duas copias divergem, e o teste
         estaria provando a errada. */
      let corpo;
      try { corpo = require('./render-despesas-shopee').scriptDasDespesas(); }
      catch (e) { corpo = '/* despesas-shopee indisponível: ' + String(e.message || e).slice(0, 120) + ' */'; }
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-cache' });
      res.end(corpo);
      return true;
    }

    if (method === 'GET' && p === (PREFIXO + '/js/plano-compra.js')) {
      let corpo;
      /* 20/11: a peça que escreve o .xlsx com a foto em cada linha vai NA FRENTE, no mesmo arquivo — o painel injeta um
         script só, e o Plano de Compra já encontra `PlanilhaXlsxFotos` quando roda. Se ela não carregar, o plano segue
         (a planilha cai no formato antigo, sem foto). */
      try {
        let xlsx = '';
        try { xlsx = require('fs').readFileSync(path.join(__dirname, 'painel', 'planilha-xlsx-fotos.js'), 'utf8') + '\n'; } catch (e) { xlsx = '/* planilha com fotos indisponível */\n'; }
        corpo = xlsx + require('./painel-plano-compra').scriptDoPlano(PREFIXO, { curvaPadrao: EMPRESA === 'good' ? 'AB' : 'A' });
      }
      catch (e) { corpo = '/* plano-compra indisponível: ' + String(e.message || e).slice(0, 120) + ' */'; }
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-cache' });
      res.end(corpo);
      return true;
    }

    if (await _rotasML(req, res, p, method, urlObj)) return true;
    if (await _rotaMargemProduto(req, res, p, method, urlObj)) return true;
    if (await _rotaMagaluApuracao(req, res, p, method, urlObj)) return true;
    if (await _rotaFotosTikTok(req, res, p, method, urlObj)) return true;
    if (await _rotaAnunciosPreco(req, res, p, method, urlObj)) return true;
    if (await _rotaAnuncioCadastro(req, res, p, method, urlObj)) return true;
    if (await _rotaExpedicaoSaida(req, res, p, method, urlObj)) return true;
    if (await _rotaShopeeEnvio(req, res, p, method, urlObj)) return true;

    /* ─── /completar-detalhes ───────────────────────────────────── */

    if (method === 'GET' && p === (PREFIXO + '/completar-detalhes')) {
      /* Codex #571/#573: `vendasSync` e `_inferCanal` NÃO são exigidos aqui — a rota nunca chama o
         primeiro e o segundo já tem `typeof` na linha que o usa. Guardar o que não é
         desreferenciado só desligava a rota inteira na GOOD. */
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      const kD = lerChaveAdmin(req, urlObj);
      const sessD = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kD === process.env.ADMIN_KEY) || (sessD && ehAdmin(sessD)))) { json(res, 404, { error: 'not found' }); return true; }
      if (typeof blingGet !== 'function') return semPeca(res, 'blingGet');
      const deD = String((urlObj.searchParams && urlObj.searchParams.get('de')) || '').slice(0, 10);
      const ateD = String((urlObj.searchParams && urlObj.searchParams.get('ate')) || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(deD) || !/^\d{4}-\d{2}-\d{2}$/.test(ateD)) { json(res, 400, { ok: false, erro: 'passe &de=AAAA-MM-DD&ate=AAAA-MM-DD' }); return true; }
      const FV = path.join(CACHE_DIR, '_vendas_dia.json');
      const atualD = readJson(FV, {});
      const confD = readJson(CONFERIDOS_FILE, {});
      const bipD = new Set(Object.values(confD).map(c => String(c && c.numero)));
      const faltando = Object.values(atualD).filter(v => {
        if (!v || v.det || v.numero == null) return false;
        if (bipD.has(String(v.numero))) return false;
        if (/cancel/i.test(String(v.situacao || ''))) return false;
        const d = String(v.data || '').slice(0, 10);
        return d >= deD && d <= ateD;
      }).sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')));
      const lote = faltando.slice(0, 40);   // ~18s por chamada — o dashboard repete até zerar
      let feitos = 0;
      // 04/08 CONSERTO: este teto era lido de '_nfHoraOrc', que so existe dentro do vendasSync.
      // Aqui ele nunca foi declarado: todo pedido SEM hora do canal estourava ReferenceError dentro
      // do try, o catch vazio engolia, e o 'v.det = 1; feitos++' logo abaixo nunca rodava — o pedido
      // ficava "faltando" pra sempre e o dashboard repetia a chamada sem nunca zerar.
      let nfHoraNoLote = 0;   // teto de consultas de hora da NF por CHAMADA
      for (const v of lote) {
        try {
          const rd = await blingGet('/pedidos/vendas/' + v.id);
          const det = (rd && rd.ok && rd.data && rd.data.data) || null;
          if (det) {
            if (!v.numero_loja && det.numeroPedidoLoja) v.numero_loja = det.numeroPedidoLoja;
            require('./inferir-canal').definirCanal(v, LOJA_MKT[String((det.loja && det.loja.id) || '')], v.numero_loja, typeof _inferCanal === 'function' ? _inferCanal : null);   // (22/12, A043) a loja OFICIAL do detalhe substitui o canal inferido
            v.it = (det.itens || []).map(i2 => ({ sku: (i2.codigo || (i2.produto && i2.produto.codigo) || '').trim() || null, d: (i2.descricao || (i2.produto && i2.produto.nome) || '').slice(0, 120) || null, qtd: Number(i2.quantidade || 1), vt: Math.round(Number(i2.valor || 0) * Number(i2.quantidade || 1) * 100) / 100 }));   // 28/07: +d = nome do produto, p/ o cartão do celular mostrar o título também nas vendas ainda não bipadas
            const tc2 = det.taxas && Number(det.taxas.taxaComissao); if (isFinite(tc2) && tc2 > 0) v.taxa_mkt = Math.round(tc2 * 100) / 100;
            const cf2 = det.taxas && Number(det.taxas.custoFrete); if (isFinite(cf2) && cf2 > 0) v.frete_mkt = Math.round(cf2 * 100) / 100;
            if (det.situacao && (det.situacao.valor || det.situacao.nome)) v.situacao = det.situacao.valor || det.situacao.nome;
            // 29/07: HORA DA VENDA pros canais que não informam (TikTok, Magalu…). Sem isso o cartão
          // caía pra data, que no filtro HOJE não diz nada. O detalhe do pedido traz o id da NF;
          // com ele pegamos a hora da EMISSÃO. Só fazemos isso quando NÃO há hora do canal, e no
          // máximo algumas por rodada, pra não pesar no limite do Bling.
          if (!v.venda_em && !v.nf_em && nfHoraNoLote < 25) {
            const nfId = (det.notaFiscal && (det.notaFiscal.id || det.notaFiscal)) || null;
            if (nfId) {
              nfHoraNoLote++;
              try {
                const rn = await blingGet('/nfe/' + nfId);
                const nfd = (rn && rn.ok && rn.data && rn.data.data) || null;
                const dEm = nfd && (nfd.dataEmissao || nfd.data_emissao || nfd.dataOperacao);
                if (dEm) v.nf_em = String(dEm).replace(' ', 'T').slice(0, 16);
              } catch (e) {}
            }
          }
          { const uf = require('./imposto-da-venda').ufDoPedido(det); if (uf) v.uf = uf; }   /* 01/01/2027: como na coleta do dia (./vendas-dia) */
          v.det = 1; feitos++;
          }
        } catch (e) {}
        if ((feitos % 10) === 0) { try { writeJson(FV, atualD); } catch (e) {} }
        await new Promise(r4 => setTimeout(r4, 430));
      }
      try { writeJson(FV, atualD); } catch (e) {}
      json(res, 200, { ok: true, feitos, restantes: Math.max(0, faltando.length - feitos) });
      return true;
    }

    // STATUS do backfill em andamento. Uso: /amb-checkout-offline/backfill-status

    /* ─── /magalu-cancelados: é das rotas comuns (lib/checkout/rotas-comuns) — ver ROTAS_DAS_PECAS ─── */

    /* ─── /custo-sync: é das rotas comuns (lib/checkout/rotas-comuns) — ver ROTAS_DAS_PECAS ─── */

    /* ─── /config-frete-magalu ──────────────────────────────────── */

    // NÍVEL de desconto do frete Magalu (config do ⚙️). GET lê, POST salva.
    // Valida por SESSÃO admin (igual config-fiscal) — chamada pelo dashboard.
    if (p === (PREFIXO + '/config-frete-magalu')) {
      const opSess = validarSessao(req.headers['cookie']);
      // Codex PR#38 (3ª rodada): "apenas admin" aceita TAMBÉM a ADMIN_KEY — mesma credencial
      // que o gate e as rotas irmãs já honram; sem isso o fluxo ?k= recebia 403 aqui e o
      // dashboard carregava config fiscal default em silêncio (números errados).
      const _kAdm = lerChaveAdmin(req, urlObj);
      const _okAdm = (process.env.ADMIN_KEY && _kAdm === process.env.ADMIN_KEY) || (opSess && ehAdmin(opSess));
      if (!_okAdm) { json(res, 403, { ok: false, erro: 'apenas admin' }); return true; }
      /* Codex #569: só expõe se a empresa CONSOME a config (AMB/Girassol via magalu-frete); senão
         o admin mudaria um nível que nenhum cálculo lê. */
      if (!cfg.pecas.configFreteMagalu) return semPeca(res, 'configFreteMagalu');
      const CFG = path.join(CACHE_DIR, '_config-frete-magalu.json');
      if (method === 'GET') { /* 25/12/2026: quem manda é o nível MEDIDO nas vendas da loja; o salvo aqui só vale sem venda que o mostre (e sem ele, sem desconto) */
        let medido = null; try { const n = require('./magalu-frete-pacote').nivelDaLoja({ empresa: EMPRESA, CACHE_DIR, readJson }).noDia(new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })); if (n.fonte === 'medido') medido = { nivel: n.nivel, mes: n.mes }; } catch (e) { medido = null; }
        json(res, 200, { ok: true, config: readJson(CFG, { nivel_desconto: 'sem' }), medido }); return true; }
      if (method === 'POST') {
        let body = {}; try { const _rb = await readBody(req); body = (_rb && typeof _rb === 'object') ? _rb : JSON.parse(_rb || '{}'); } catch (e) {}
        let nivel = '50'; if (['sem', '25', '50'].includes(body.nivel_desconto)) nivel = body.nivel_desconto;
        writeJson(CFG, { nivel_desconto: nivel, em: new Date().toISOString() });
        json(res, 200, { ok: true, salvo: nivel }); return true;
      }
    }

    // SONDA de dimensões de um produto — pra ver os nomes EXATOS dos campos (largura/altura/
    // profundidade/peso) que o cálculo de frete Magalu vai usar.
    // REMOVIDA por segurança após cumprir o diagnóstico (usava ?k= na query e expunha o
    // produto cru). As dimensões vêm de blingGet('/produtos/{id}').dimensoes, já confirmado.

    /* ─── /tiktok-custo-devolucoes: é das rotas comuns (lib/checkout/rotas-comuns) — ver ROTAS_DAS_PECAS ─── */

    /* ─── /vendas-sync ──────────────────────────────────────────── */

    if (method === 'GET' && p === (PREFIXO + '/vendas-sync')) {
      const k = lerChaveAdmin(req, urlObj);
      const sessV = validarSessao(req.headers['cookie']);
      /* 11/11 (auditoria do acesso do estoquista): só ADMIN (chave ou sessão de admin) — antes qualquer operador logado alcançava pelo endereço */
      if (!((process.env.ADMIN_KEY && k === process.env.ADMIN_KEY) || (sessV && typeof ehAdmin === 'function' && ehAdmin(sessV)))) { json(res, 404, { error: 'not found' }); return true; }
      if (typeof vendasSync !== 'function') return semPeca(res, 'vendasSync');   /* antes do status: não finge sincronizador ocioso */
      if (urlObj.searchParams.get('status')) { json(res, 200, { ok: true, rodando: _vsy.rodando, fase: _vsy.fase || null, vendas_na_janela: _vsy.total, atualizado_em: _vsy.atualizado_em, erro: _vsy.erro,
        // b33: as fases direto-do-marketplace precisam APARECER — sem isto o status diz
        // 'fim' sem contar se o ML/Shopee/Magalu trouxeram alguma coisa (ou por que não).
        rodada_em: _vsy.rodada_em || null,
        ml_direto: _vsy.ml_direto || null, shopee_direto: _vsy.shopee_direto || null, mg_direto: _vsy.mg_direto || null,
        provisorias: (() => { try { const a2 = readJson(path.join(CACHE_DIR, '_vendas_dia.json'), {}) || {};
          let ml = 0, sh = 0, mg = 0;
          for (const k2 of Object.keys(a2)) { if (k2.startsWith('ml:')) ml++; else if (k2.startsWith('sh:')) sh++; else if (k2.startsWith('mg:')) mg++; }
          return { ml, shopee: sh, magalu: mg, total_no_arquivo: Object.keys(a2).length };
        } catch (e) { return null; } })() }); return true; }
      vendasSync().catch(() => {});
      json(res, 200, { ok: true, iniciado: true });
      return true;
    }



    // salva a localização de um SKU no Bling (PATCH /produtos/{id}) + atualiza o cache + registra quem editou


    // auditoria: log de edições de localização (quem mudou o quê e quando). uso: /localizacoes-log


    // busca um produto por SKU ou EAN (telinha de consulta/edição de localização do estoquista)


    // ─── debug: onde o Bling guarda a localização de um SKU ───

    /* ═══ BLOCO 2 (02/10) — quatro rotas, com empresa no banco, no token e nas envs ═══ */
    /* ─── /compras-sonda (24/11): o app desta empresa no Bling pode ler/criar Pedido de Compra? Só o veredito ─── */
    if (method === 'GET' && p === (PREFIXO + '/compras-sonda')) {
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      const kQ = lerChaveAdmin(req, urlObj);
      const sessQ = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kQ === process.env.ADMIN_KEY) || (sessQ && ehAdmin(sessQ)))) { json(res, 404, { error: 'not found' }); return true; }
      /* 26/11 — ?fornecedores=1 (&q=texto): os tipos de contato e se a lista aceita filtro por tipo e busca por texto.
         Só contagens e códigos — nenhum dado de contato sai daqui (lib/checkout/compras-fornecedores-sonda). */
      if (urlObj.searchParams.get('fornecedores') === '1') {
        const f = await require('./compras-fornecedores-sonda').sondarFornecedores(blingGet, { q: urlObj.searchParams.get('q') });
        json(res, 200, Object.assign({ ok: true, empresa: EMPRESA }, f));
        return true;
      }
      const v = await require('./compras-bling-sonda').sondarCompras(blingGet);
      json(res, 200, Object.assign({ ok: true, empresa: EMPRESA }, v));
      return true;
    }

    /* ─── /compras-fornecedores e /compras-pedido (26/11): lançar o Pedido de Compra no Bling a partir dos itens marcados
       no Plano de Compra (lib/checkout/compras-lancar). Só admin. O POST com `ensaio:true` só confere e devolve o
       resumo (não fala de escrita com o Bling); sem ele, CRIA o pedido — uma tentativa, com a chave da tela. ─── */
    if ((method === 'GET' && p === (PREFIXO + '/compras-fornecedores')) || (method === 'POST' && p === (PREFIXO + '/compras-pedido'))) {
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      const kL = lerChaveAdmin(req, urlObj);
      const sessL = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kL === process.env.ADMIN_KEY) || (sessL && ehAdmin(sessL)))) { json(res, 404, { error: 'not found' }); return true; }
      if (!blingGet) return semPeca(res, 'blingGet');
      if (typeof cfg.pecas.blingWrite !== 'function') return semPeca(res, 'blingWrite');
      const L = _comprasLancar();
      if (method === 'GET') {
        const f = await L.fornecedores(urlObj.searchParams.get('novo') === '1');
        json(res, 200, f.ok ? { ok: true, empresa: EMPRESA, fornecedores: f.lista, incompleto: !!f.incompleto, lido_em: f.lido_em } : { ok: false, empresa: EMPRESA, erro: f.motivo });
        return true;
      }
      let corpo = {}; try { const _rb = await readBody(req); corpo = (_rb && typeof _rb === 'object') ? _rb : JSON.parse(_rb || '{}'); } catch (e) { corpo = {}; }
      if (!corpo || typeof corpo !== 'object') corpo = {};
      const pedido = { fornecedor: corpo.fornecedor, data_prevista: corpo.data_prevista, itens: corpo.itens };
      if (corpo.ensaio === true) {
        const m = await L.montar(pedido);
        json(res, 200, m.ok ? { ok: true, ensaio: true, empresa: EMPRESA, resumo: m.resumo, marca: m.marca } : { ok: false, ensaio: true, empresa: EMPRESA, erros: m.erros });
        return true;
      }
      /* `repetir: true` = o dono viu o aviso de pedido IGUAL enviado há pouco, conferiu no Bling e quer outro mesmo assim */
      if (corpo.repetir === true) pedido.repetir = true;
      if (typeof corpo.marca === 'string') pedido.marca = corpo.marca;   /* o que a conferência devolveu (Codex A127) */
      const r = await L.lancar(pedido, corpo.chave);
      json(res, 200, Object.assign({ empresa: EMPRESA }, r));
      return true;
    }

    /* ─── /plano-compra ─────────────────────────────────────────── */

    if (method === 'GET' && p === (PREFIXO + '/plano-compra')) {
      if (!blingGet) return semPeca(res, 'blingGet');
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      if (!primeiraImagem) return semPeca(res, 'primeiraImagem');
      if (!supaCfg) return semPeca(res, 'supaCfg');
      const kC = lerChaveAdmin(req, urlObj);
      const sessC = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kC === process.env.ADMIN_KEY) || (sessC && ehAdmin(sessC)))) { json(res, 404, { error: 'not found' }); return true; }
      const par = n => Number((urlObj.searchParams && urlObj.searchParams.get(n)) || '');
      /* Codex #582 r3 (P1): ZERO É UMA ESCOLHA, não "não informou". O `|| 4` trocava
         `lead=0` por 4 meses em silêncio — a tela mostrava 0 e a conta usava 4, inflando a
         compra sem ninguém ver. Quem tem reposição imediata (produto de pronta-entrega) pedia
         4 meses de estoque a mais. Só valor AUSENTE ou inválido cai no padrão. */
      /* Codex #582 (P2, acerto): LÊ O VALOR CRU. O `par()` já aplica o próprio tratamento, e
         com ele um "0" podia chegar aqui como vazio — o `_n` então devolvia o padrão e o
         conserto do zero não valia. Agora pega o parâmetro direto da URL. */
      const _cru = (nome) => {
        const v = (urlObj && urlObj.searchParams) ? urlObj.searchParams.get(nome) : null;
        return (v == null) ? '' : String(v).trim();
      };
      const _n = (nome, pad) => { const v = _cru(nome); const x = Number(v.replace(',', '.')); return (v !== '' && isFinite(x)) ? x : pad; };
      const lead = Math.min(24, Math.max(0, _n('lead', 4)));           // meses até a mercadoria chegar
      const cob  = Math.min(24, Math.max(0.5, _n('cob', 5)));       // meses de estoque desejados DEPOIS que chegar
      const seg  = Math.min(6, Math.max(0, _n('seg', 0)));          // 29/07: sem colchão separado — a cobertura escolhida já é a decisão
      const curva = String((urlObj.searchParams && urlObj.searchParams.get('curva')) || 'todas').toUpperCase();
      const mult = Math.max(1, par('mult') || 1);                      // múltiplo de compra (caixa fechada)
      const DIA = 30.4;
      const hojeC = new Date();
      /* 20/11 (o dono): "acho legal ter um filtro... últimos 30 dias, 60, 90, 180, ano 2026. e um período pra eu escolher
         ... de tal data até tal data". O período em que o ritmo é medido sai da peça (lib/checkout/plano-compra-periodo):
         ?base=N (como sempre), ?periodo=ano, ou ?de=&ate=. Pedido de período que não dá pra atender é recusado dizendo
         por quê — nunca troca calado pelo padrão (o plano sairia de outro período, com cara de ser o pedido). */
      const PP = require('./plano-compra-periodo');
      const per = PP.periodo({ de: _cru('de'), ate: _cru('ate'), periodo: _cru('periodo'), base: par('base') }, hojeC);
      if (!per.ok) { json(res, 400, { ok: false, erro: per.erro }); return true; }
      const base = per.dias;                                            // dias do período usado pra medir o ritmo
      const deC = per.de, ateC = per.ate;

      // ── 1) ritmo, faturamento e margem por SKU, do histórico ──
      const { url: uC, key: kkC } = supaCfg(EMPRESA);
      if (!uC || !kkC) { json(res, 500, { ok: false, erro: 'Supabase não configurado' }); return true; }
      const HC = { apikey: kkC, Authorization: 'Bearer ' + kkC };
      const { corte30, corte60 } = PP.cortes(hojeC);   /* 26/12 (Codex A119): 30 datas em cada mês, no dia de São Paulo */
      let acc = {}, histConferido = true;
      /* 21/11: com o período à escolha (até 730 dias, o ano inteiro), o teto de 120 mil linhas ficou curto pra empresa
         grande — passava dele e o plano saía com erro. E a leitura ia por OFFSET: o backfill, a caça da Magalu e a
         varredura de cancelados APAGAM linhas do histórico enquanto ela anda, e cada linha apagada desloca as seguintes —
         a leitura PULA vendas e o plano sai MENOR, sem aviso (o mesmo defeito que o Codex achou na medição de órfãos,
         PR#62). Agora: paginação por CHAVE (id > último lido — nada se desloca) e o teto da medição de órfãos, 300 mil
         linhas. Passou dele, continua erro: plano incompleto não sai com cara de completo. */
      const TETO_LINHAS_PLANO = 300000;
      /* 28/12 (Codex A125, A128): cada página tem prazo (conexão E corpo) e a leitura inteira também; e se o histórico do período foi
         refeito no meio dela (as mesmas vendas voltam com id novo e contariam duas vezes), lê tudo de novo */
      const PRAZOS_PLANO = { pagina: 30000, leitura: 5 * 60000 };
      const buscaC = (u, o) => fetch(u, o);
      const lerVendas = async () => {
        const acc = {}, t0C = Date.now();
        let ultimoId = 0, lidas = 0, completo = false;
        while (lidas < TETO_LINHAS_PLANO) {
          /* Codex #571: falha de histórico NÃO é "zero vendas" — este plano dirige compra e
             investimento. Página que falha (1ª ou qualquer outra) derruba a resposta. */
          const ln = await require('./historico')._paginaComPrazo(buscaC, uC.replace(/\/+$/, '') + '/rest/v1/vendas_historico?empresa=eq.' + EMPRESA + '&data_venda=gte.' + deC + '&data_venda=lte.' + ateC +
                    '&id=gt.' + ultimoId + '&select=id,sku,descricao,quantidade,valor_produto,margem,data_venda&order=id.asc&limit=1000', { headers: HC }, lidas, 1000, t0C, PRAZOS_PLANO);
          if (!ln.length) { completo = true; break; }
          let maior = ultimoId;
          for (const l of ln) {
            const id = Number(l.id);
            /* a chave tem que andar: id ausente, torto ou que não passa do último faria a leitura repetir ou parar no meio */
            if (!(Number.isSafeInteger(id) && id > ultimoId)) throw new Error('histórico de vendas veio sem a chave em ordem (depois do id ' + ultimoId + ')');
            if (id > maior) maior = id;
            const sk = l.sku; if (!sk) continue;
            if (!acc[sk]) acc[sk] = { sku: sk, desc: l.descricao || '', un: 0, fat: 0, mar: 0, unMg: 0, un30: 0, un3060: 0, ult: '', pri: '' };
            const o = acc[sk], q = Number(l.quantidade) || 0, d = String(l.data_venda || '').slice(0, 10);
            if (q > 0 && d > o.ult) o.ult = d;   /* a última venda DENTRO do período */
            if (q > 0 && d && (!o.pri || d < o.pri)) o.pri = d;   /* 23/11: e a primeira — a janela em que o produto vendeu */
            o.un += q; o.fat += Number(l.valor_produto) || 0;
            if (l.margem != null && l.margem !== '' && isFinite(Number(l.margem))) { o.mar += Number(l.margem); o.unMg += q; }   /* Codex A120: margem ausente é "não sei" */
            if (d >= corte30) o.un30 += q; else if (d >= corte60) o.un3060 += q;
          }
          ultimoId = maior; lidas += ln.length;
          if (ln.length < 1000) { completo = true; break; }
        }
        if (!completo) throw new Error('histórico de vendas passou do limite de ' + (TETO_LINHAS_PLANO / 1000) + ' mil linhas — plano incompleto; escolha um período menor');
        return acc;
      };
      try {
        const TNM = require('./historico-troca-no-meio');
        const lido = await TNM.semTrocaNoMeio(() => TNM.assinatura({ fetch: buscaC, url: uC, headers: HC, empresa: EMPRESA, de: deC, ate: ateC }), lerVendas);
        acc = lido.valor; histConferido = lido.conferido;
      } catch (e) { json(res, 500, { ok: false, erro: String(e.message || e) }); return true; }

      // ── 2) a curva ABC por faturamento do período (lib/curva-abc) e 3) saldo, custo e imagem (cache próprio) ──
      const F_PROD = path.join(CACHE_DIR, '_prod_compra.json');
      const cacheP = readJson(F_PROD, {});
      const custos = readJson(path.join(CACHE_DIR, '_custos.json'), {});
      /* 25/11 — o saldo em LOTE (lib/checkout/plano-compra-saldos): o cadastro (id, nome, imagem) de cada SKU é resolvido
         uma vez e vale 30 dias; o saldo é relido em lote (40 por chamada) quando a leitura guardada tem mais de 5 minutos.
         Antes era produto a produto, guardado 12 h — o dono: "pegar alguma forma o estoque mais rápido imediato". */
      /* 28/12 (Codex A124) — dois códigos do MESMO produto (SKU renomeado) são uma linha só (lib/checkout/plano-compra-mesmo-produto):
         junta ANTES da curva, e de novo se a leitura dos cadastros descobriu mais um. */
      const MP = require('./plano-compra-mesmo-produto');
      const vendidos = Object.values(acc).filter(x => x.un > 0);
      let alvo = [], _sal = null, semConferir = new Set(), desenho = null;
      for (let volta = 1; ; volta++) {
        const cf = await MP.conferir({ lista: vendidos, cache: cacheP, blingGet, primeiraImagem });
        semConferir = cf.sem_conferir;
        const lista = MP.juntar(vendidos, cacheP), novo = MP.desenho(lista);
        /* nada foi relido e ninguém mudou de par: vale a conta da volta anterior. O par pode mudar SEM releitura aqui (Codex #2434): o cadastro
           vencido do código antigo é lido junto com os saldos, e é lá que se descobre que ele foi trocado */
        if (volta > 1 && !cf.relidos && novo === desenho) break;
        desenho = novo; lista.sort((a, b) => b.fat - a.fat);
        const classe = require('../curva-abc').curvaAbc(lista, x => x.fat);
        for (const x of lista) x.curva = classe.get(x);
        alvo = lista.filter(x => curva === 'TODAS' || x.curva === curva || (curva === 'AB' && (x.curva === 'A' || x.curva === 'B')));
        const _s = await require('./plano-compra-saldos').saldosDoPlano({ alvo, cache: cacheP, blingGet, primeiraImagem,
          guardar: () => writeJson(F_PROD, cacheP) });
        _sal = _sal ? Object.assign(_s, { falhas: _sal.falhas + _s.falhas }) : _s;
        if (volta >= 5) break;
      }
      /* o Bling não respondeu se os dois são o mesmo: nenhum dos dois ganha "comprar" (cada um descontaria o estoque inteiro) */
      for (const g of MP.repetidos(alvo, cacheP).values()) for (const x of g) semConferir.add(x.sku);
      for (const x of alvo) if ((x.skus || [x.sku]).some(k => semConferir.has(k))) { x.saldo = null; x.cad_motivo = 'outro código aponta pro mesmo produto no Bling e não consegui conferir agora — calcule de novo daqui a pouco'; }
      try { writeJson(F_PROD, cacheP); } catch (e) {}

      /* ── 3b) a ÚLTIMA VENDA dos produtos zerados (o dono: "se tiver saldo 0, mostrando estoque zerado em e aí a data...
         assim consigo ter noção se acabou faz mto tempo ou não"). O dia em que o saldo zerou ninguém guarda; a última
         venda, sim. Período que termina hoje: já veio na leitura acima. Período que termina no PASSADO: o produto pode
         ter vendido depois — pergunta ao histórico a última venda de cada zerado (uma consulta curta por SKU, poucas
         por vez). O que não responder fica sem data. ── */
      /* 24/11 — o EAN na planilha (o dono monta o pedido do fornecedor com "o sku, o EAN, e a quantidade"). Vem do que o
         checkout JÁ guarda (SKU → EAN dos pedidos que passaram por ele): nenhuma chamada a mais ao Bling. O que o
         checkout não conhece fica sem EAN (vazio, nunca um número inventado). */
      let _eansC = {};
      try { _eansC = (typeof skuEanCache === 'function' && skuEanCache()) || {}; } catch (e) { _eansC = {}; }
      /* 24/11 — O QUE ESTÁ A CAMINHO: os Pedidos de Compra em aberto no Bling, por SKU (lib/checkout/compras-a-caminho).
         Entra na conta (comprar = precisa − saldo − a caminho) e na tela, com a data prevista. Se não der pra ler, é
         "não sei": o comprar NÃO desconta nada e a resposta diz isso — nunca uma soma pela metade. */
      const AC = require('./compras-a-caminho');
      const hojeSPc = PP.diaSP(hojeC);
      const caminho = await _aCaminho(_cru('caminho') === 'novo', hojeSPc);
      /* 01/01/2027 (auditoria do GPT, GD06) — o que está vindo é do produto pelo ID dele no Bling (lib/checkout/compras-a-caminho › doProduto): o SKU
         trocado ou reaproveitado casava a compra errada. `donos`: o id de cada cadastro conferido → o SKU dele */
      const SP = require('./plano-compra-saldos'), donos = new Map(), vindoUsados = new Set();
      for (const k of Object.keys(cacheP)) if (SP.cadastroVale(cacheP[k], k, hojeC.getTime())) donos.set(String(cacheP[k].id), k);
      const zerado = (x) => x.saldo != null && x.saldo <= 0;
      const codigosDe = (x) => x.skus || [x.sku];   /* o produto que trocou de código tem mais de um */
      let ultimas = null;
      if (per.ate < PP.diaSP(hojeC)) {   /* só o período escolhido por datas pode terminar antes de hoje */
        ultimas = await PP.ultimasVendas([].concat(...alvo.filter(zerado).map(codigosDe)), async (sku, signal) => {
          const rq = await fetch(uC.replace(/\/+$/, '') + '/rest/v1/vendas_historico?empresa=eq.' + EMPRESA + '&sku=eq.' + encodeURIComponent(sku) +
            '&quantidade=gt.0&select=data_venda&order=data_venda.desc&limit=1', { headers: HC, signal });
          if (!rq.ok) return null;
          const ln = await rq.json();
          return (Array.isArray(ln) && ln[0] && ln[0].data_venda) || null;
        });
      }

      // ── 4) a conta ──
      const horizonteDias = Math.round((lead + cob + seg) * DIA);
      const leadDias = Math.round(lead * DIA);
      /* 23/11 (o dono: "contar o período em que teve venda... pode ter 1 coluna só disso"): o ritmo COM ESTOQUE — as vendas
         divididas só pelos dias da janela em que o produto vendeu (peça: janelaComVenda) — sai sempre, numa coluna própria.
         ?ritmo=estoque faz a CONTA (precisa, comprar, investir) usar ele; sem janela que meça (curta demais), o produto fica
         no ritmo do período e a linha diz qual ritmo valeu. Sem o parâmetro, tudo como antes. */
      const usarEstoque = String(_cru('ritmo')).toLowerCase() === 'estoque';
      const terminaHoje = per.tipo !== 'datas' || per.ate === PP.diaSP(hojeC);
      const itens = alvo.map(x => {
        // ── 09/08: DUPLA CONTAGEM DA ALTA — corrigido ────────────────────────────
        // O código pegava a mistura 70% recente + 30% média (que JÁ reflete a alta,
        // porque a média recente subiu) e AINDA multiplicava por (1 + tendência/2) —
        // ou seja, contava a mesma subida duas vezes.
        // No KP16 isso dava 26,20/dia, MAIOR que o melhor mês já vendido (24,20/dia).
        // O plano pedia 7.074 un. pra 270 dias, contra 2.346 pela média do período.
        // Agora: um peso só, que cai conforme o horizonte cresce, e teto no melhor mês.
        // O teto no ritmo recente é DE PROPÓSITO e só pega no produto em QUEDA:
        // se o último mês vendeu menos, o plano compra pelo ritmo NOVO, não pela média
        // antiga. Comprar estoque é assimétrico — errar pra menos você repõe, errar pra
        // mais vira dinheiro parado.
        // 20/11: a conta mora em lib/checkout/plano-compra-periodo (`ritmo`), a mesma, sem mudar um número. Período que
        // NÃO termina hoje (ou menor que 30 dias) é a média pura dele — sem o peso do último mês, que não faz parte dele.
        /* 14/12 (revisão do Codex de 14/12, R17 — a mesma regra da previsão): vendeu no último mês e nada no anterior é "sem
           base anterior", não +100% (crescimento sobre zero não tem porcentagem). E, como na previsão (13/12, 6.3), só com 60
           dias lidos: com menos, o mês anterior não está no período e TODO produto que vendeu saía "▲ 100%" (base de 30).
           Só a exibição: o `ritmo` não usa a tendência */
        const temAnteriores = !!per.mistura && per.dias >= 60;
        const semBaseAnterior = temAnteriores && !(x.un3060 > 0) && x.un30 > 0;
        const tend = !temAnteriores || semBaseAnterior ? null : (x.un3060 > 0 ? ((x.un30 - x.un3060) / x.un3060) : 0);
        const mdPeriodo = PP.ritmo({ un: x.un, un30: x.un30, dias: base, horizonteDias, mistura: per.mistura });
        const janela = PP.janelaComVenda({ pri: x.pri, ult: x.ult, ate: ateC, terminaHoje, temSaldo: x.saldo != null && x.saldo > 0 });
        /* a mesma conta, na janela: o peso do último mês só quando a janela vai até hoje (e tem 30 dias ou mais) */
        const mdEstoque = janela ? PP.ritmo({ un: x.un, un30: x.un30, dias: janela.dias, horizonteDias, mistura: per.mistura && janela.ate === ateC && janela.dias >= PP.DIAS_PRA_MISTURA }) : null;
        const ritmoUsado = (usarEstoque && mdEstoque != null) ? 'estoque' : 'periodo';
        const md = ritmoUsado === 'estoque' ? mdEstoque : mdPeriodo;
        const custoUn = MP.custoDoProduto(x.sku, cacheP, custos);
        const { mc: mcUn, cobertura: mgCob } = PP.margemPorUnidade({ un: x.un, un_com_margem: x.unMg, margem: x.mar });   /* null = não sei */
        /* Codex #571: saldo DESCONHECIDO (fora do teto de 260 consultas, cache nulo, erro do
           Bling) não é zero — tratar como zero mandava comprar a necessidade inteira e inflava
           o total. Sem saldo não há quantidade a comprar nem investimento: fica null. */
        const saldoSabido = x.saldo != null;
        const saldo = saldoSabido ? x.saldo : 0;
        const precisa = Math.ceil(md * horizonteDias);
        const cadX = cacheP[x.sku], idX = SP.cadastroVale(cadX, x.sku, hojeC.getTime()) ? cadX.id : null;
        const outrosCod = idX == null ? null : MP.codigosPraCompra(x.sku, cacheP);   /* (os da linha, x.skus, foram conferidos agora) */
        const vindo = caminho.ok ? AC.doProduto(caminho, { id: idX, codigos: codigosDe(x).concat(outrosCod ? outrosCod.certos : []), duvida: outrosCod ? outrosCod.duvida : [], hoje: hojeSPc, donoDe: (id) => donos.get(id) }) : null;
        const ac = vindo ? vindo.ac : null, conferir = vindo ? vindo.conferir : null;
        if (vindo) for (const u of vindo.usados) vindoUsados.add(u);
        const qCaminho = caminho.ok ? (ac ? ac.qtd : 0) : null;   /* null = não sei (não li os pedidos de compra) */
        let comprar = saldoSabido ? Math.max(0, precisa - saldo - (qCaminho || 0)) : null;
        if (conferir) comprar = null;   /* (GD06) tem compra com este SKU em outro cadastro do Bling: descontar ou não muda a conta — ninguém chuta */
        if (saldoSabido && mult > 1 && comprar > 0) comprar = Math.ceil(comprar / mult) * mult;
        const acabaEm = (saldoSabido && md > 0) ? Math.floor(saldo / md) : null;
        const diasSemEstoque = (acabaEm != null) ? Math.max(0, leadDias - acabaEm) : 0;
        /* Codex A120: sem saldo não dá pra saber; não vai faltar = nada em risco; vai faltar e a margem não é conhecida = não sei (nunca R$ 0) */
        const vaoFaltar = diasSemEstoque * md;
        const risco = !saldoSabido ? null : !(vaoFaltar > 0) ? 0 : mcUn == null ? null : vaoFaltar * Math.max(0, mcUn);
        /* vai faltar ANTES de chegar: ainda tem saldo, mas ele acaba antes da data prevista (atrasado = não sei quando chega) */
        const diasPraChegar = (ac && ac.chega && !ac.atrasado) ? AC.diasAte(hojeSPc, ac.chega) : null;
        const vaiFaltar = !!(saldoSabido && saldo > 0 && acabaEm != null && diasPraChegar != null && acabaEm < diasPraChegar);
        return {
          sku: x.sku, ean: codigosDe(x).map(k => PP.eanValido(_eansC[k])).find(Boolean) || null, junta: x.junta, nome: x.nome || x.desc, img: x.img || null, curva: x.curva,
          /* fora da mistura, "últimos 30 dias" e tendência não fazem parte do período medido: ficam sem valor (não zero) */
          un: x.un, un30: per.mistura ? x.un30 : null, un_30_60: per.mistura ? x.un3060 : null, tendencia: tend == null ? null : Math.round(tend * 100),
          sem_base_anterior: semBaseAnterior,
          /* só do produto ZERADO, e só quando sei: a data da última venda */
          ultima_venda: zerado(x) ? ((ultimas ? codigosDe(x).map(k => ultimas[k]).filter(Boolean).sort().pop() : x.ult) || null) : null,
          md: Math.round(md * 1000) / 1000, saldo: saldoSabido ? x.saldo : null, acaba_em: acabaEm,
          md_periodo: Math.round(mdPeriodo * 1000) / 1000, md_estoque: mdEstoque == null ? null : Math.round(mdEstoque * 1000) / 1000,
          dias_com_venda: janela ? janela.dias : null, ritmo_usado: ritmoUsado,
          a_caminho: qCaminho, chega: ac ? ac.chega : null, a_caminho_atrasado: !!(ac && ac.atrasado), a_caminho_sem_data: !!(ac && ac.sem_data),
          a_caminho_pedidos: ac ? ac.pedidos : [], vai_faltar: vaiFaltar, a_caminho_conferir: conferir || undefined,
          precisa, comprar, custo_un: custoUn,
          investir: (custoUn != null && comprar != null) ? Math.round(comprar * custoUn * 100) / 100 : null,
          mc_un: mcUn == null ? null : Math.round(mcUn * 100) / 100, margem_cobertura: mgCob,
          risco: risco == null ? null : Math.round(risco * 100) / 100, faltam_un: Math.round(vaoFaltar),
          sem_saldo: !saldoSabido, sem_saldo_porque: (!saldoSabido && x.cad_motivo) || undefined, sem_custo: custoUn == null
        };
      });
      /* a ordem: o maior lucro em risco; depois quem VAI FALTAR e não tem a margem apurada (o que mais falta antes — sem valor não é o fim da
         lista, Codex A120); depois o resto, pelo lucro do que há a comprar */
      const vez = (i) => (i.risco > 0 ? 0 : i.risco == null && !i.sem_saldo ? 1 : 2);
      itens.sort((a, b) => (vez(a) - vez(b)) || (vez(a) === 0 ? b.risco - a.risco : vez(a) === 1 ? b.faltam_un - a.faltam_un : 0) || (((b.mc_un || 0) * (b.comprar || 0)) - ((a.mc_un || 0) * (a.comprar || 0))));

      const tot = itens.reduce((a, c) => ({ investir: a.investir + (c.investir || 0), risco: a.risco + (c.risco || 0), skus: a.skus + (c.comprar > 0 ? 1 : 0) }), { investir: 0, risco: 0, skus: 0 });
      json(res, 200, { ok: true, lead, cob, seg, base, curva, mult, horizonte_dias: horizonteDias,
        de: deC, ate: ateC, periodo: { tipo: per.tipo, dias: per.dias, mistura: per.mistura }, ritmo: usarEstoque ? 'estoque' : 'periodo', skus: itens.length,
        historico_sem_conferir: !histConferido,   /* 28/12 (Codex A128): não deu pra confirmar se o histórico foi refeito durante a leitura */
        saldo_lido_em: _sal.saldo_lido_em, saldos_com_falha: _sal.falhas,   /* 25/11: de quando é o saldo mais antigo usado; e se algum lote/cadastro falhou */
        skus_sem_margem: itens.filter(i => i.risco == null && !i.sem_saldo).length,   /* vão faltar e a margem não está apurada: fora do lucro em risco */
        skus_sem_saldo: itens.filter(i => i.sem_saldo).length,   /* sem saldo não entra em comprar/investir */
        totais: { investir: Math.round(tot.investir * 100) / 100, risco: Math.round(tot.risco * 100) / 100, skus_a_comprar: tot.skus },
        a_caminho: caminho.ok
          ? { ok: true, pedidos: caminho.pedidos, incompleto: !!caminho.incompleto, itens_sem_codigo: caminho.itens.filter((u) => !u.codigo && !vindoUsados.has(u)).length, lido_em: caminho.lido_em,
              skus_a_conferir: itens.filter((i) => i.a_caminho_conferir).length || undefined,
              skus_fora_do_plano: new Set(caminho.itens.filter((u) => u.codigo && !vindoUsados.has(u)).map((u) => u.codigo)).size }
          : { ok: false, motivo: caminho.motivo, lido_em: caminho.lido_em },
        itens });
      return true;
    }

    // 01/08 — faturamento do ML (billing oficial): dispara, status e resumo por período

    /* ─── /status-mkt ───────────────────────────────────────────── */

    if (method === 'GET' && p === (PREFIXO + '/status-mkt')) {
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      if (!garantirTokenML) return semPeca(res, 'garantirTokenML');
      const kS = lerChaveAdmin(req, urlObj);
      const sessS = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kS === process.env.ADMIN_KEY) || (sessS && ehAdmin(sessS)))) { json(res, 404, { error: 'not found' }); return true; }
      const deS = String((urlObj.searchParams && urlObj.searchParams.get('de')) || '').slice(0, 10);
      const ateS = String((urlObj.searchParams && urlObj.searchParams.get('ate')) || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(deS) || !/^\d{4}-\d{2}-\d{2}$/.test(ateS)) { json(res, 400, { ok: false, erro: 'passe &de=&ate=' }); return true; }
      const FS = path.join(CACHE_DIR, '_vendas_dia.json');
      const atualS = readJson(FS, {});
      /* 14/10 (parecer do Codex, 6.6): SEM a base de vendas do dia o filtro abaixo dava zero pedidos e a resposta anunciava
         ml/shopee/tiktok como CONFERIDOS com checados:0. Base ausente é "não sei", e a resposta diz isso.
         26/12: base vazia porque NÃO HOUVE VENDA é outra coisa — quem sabe é a coleta, que marca a leitura inteira do Bling
         (lib/checkout/cancelamentos-aviso). Aí não há o que conferir, e a tela não ganha aviso. */
      const AVISO = require('./cancelamentos-aviso');
      if (!atualS || typeof atualS !== 'object' || !Object.keys(atualS).length) {
        const leitura = AVISO.ultimaLeitura(CACHE_DIR, readJson), vazia = AVISO.semVendaDeVerdade(leitura, Date.now()), semVenda = vazia && AVISO.cobre(leitura, deS, ateS);
        json(res, 200, Object.assign({ ok: true, checados: 0, cancelados_agora: 0, numeros: [] }, semVenda
          ? { sem_vendas: true, canais_checados: ['ml', 'shopee', 'tiktok'], sem_cobertura: [] }
          : { sem_base: true, canais_checados: [], sem_cobertura: ['ml', 'shopee', 'tiktok', 'magalu', 'amazon', 'olist'], aviso_base: vazia ? AVISO.FRASE_ANTIGO : AVISO.fraseSemLista(leitura) }));
        return true;
      }
      const noPeriodo = Object.values(atualS).filter(v => {
        if (!v || v.numero == null || !v.numero_loja) return false;
        if (/cancel/i.test(String(v.situacao || ''))) return false;   // já sabemos que caiu
        const d = String(v.data || '').slice(0, 10);
        return d >= deS && d <= ateS;
      });
      let checados = 0, cancelados = [];
      /* Codex #571: cobertura declarada = cobertura REAL, por canal (como o TikTok). Sem pedido
         do canal no período não há o que checar e segue verdadeiro; com pedido, só vale se TODOS
         foram verificados (token ok, resposta ok). */
      let mlFalhas = 0, shFalhas = 0;
      // ── ML ──
      const alvoML = noPeriodo.filter(v => v.marketplace === 'ml' || v.marketplace === 'mercadolivre').slice(0, 80);
      if (alvoML.length) {
        let tkS = null; try { tkS = garantirTokenML ? await garantirTokenML() : null; } catch (e) {}
        if (!tkS) mlFalhas = alvoML.length;
        if (tkS) {
          for (const v of alvoML) {
            try {
              const nlS = String(v.numero_loja).replace(/\D/g, '');
              let rS = await fetch('https://api.mercadolibre.com/orders/' + nlS, { headers: { Authorization: 'Bearer ' + tkS } });
              let dS = await rS.json().catch(() => null);
              if (!rS.ok) {   // pode ser PACK (carrinho): pega o 1º pedido de dentro
                const rp = await fetch('https://api.mercadolibre.com/packs/' + nlS, { headers: { Authorization: 'Bearer ' + tkS } });
                const dp = await rp.json().catch(() => null);
                const o1 = dp && dp.orders && dp.orders[0];
                if (o1) { rS = await fetch('https://api.mercadolibre.com/orders/' + (o1.id || o1), { headers: { Authorization: 'Bearer ' + tkS } }); dS = await rS.json().catch(() => null); }
              }
              if (rS.ok && dS) checados++; else mlFalhas++;
              if (rS.ok && dS && String(dS.status || '').toLowerCase() === 'cancelled') {
                v.situacao = 'Cancelado no Mercado Livre'; v.cancelado_mkt = 1; cancelados.push(v.numero);
              }
            } catch (e) { mlFalhas++; }
            await new Promise(r5 => setTimeout(r5, 260));
          }
        }
      }
      // ── SHOPEE (em lote de 20 pela rota interna do shopee-nf-sync) ──
      // 11/08 — ATENÇÃO: existe UM SÓ serviço Shopee, multi-loja (`/amb`, `/girassol`, `/good`).
      // O host tem nome de girassol por ter sido o primeiro, mas atende as três empresas; o repo
      // chama-se ambtotal-shopee-nf-sync-x-bling. Eu tinha apontado a AMB pro nome do REPO —
      // hostname que não existe no Render — e TODA chamada de escrow do ano voltou 404 "Not Found"
      // (era a causa do escrow_sem_resposta em 100% dos pedidos Shopee desde janeiro).
      const alvoSH = noPeriodo.filter(v => v.marketplace === 'shopee').slice(0, 60);
      const SHU = _env('SHOPEE_SYNC_URL') || process.env.SHOPEE_SYNC_URL || 'https://girassol-shopee-sync-organizar-envio.onrender.com';   /* 09/11: + a env sem prefixo (a cópia da Girassol lia essa), como já era a chave */
      const SHK = _env('SHOPEE_SYNC_KEY') || process.env.SHOPEE_SYNC_KEY || '';
      if (alvoSH.length && !SHK) shFalhas = alvoSH.length;
      if (alvoSH.length && SHK) {
        for (let i = 0; i < alvoSH.length; i += 20) {
          const fatia = alvoSH.slice(i, i + 20);
          try {
            const rSh = await fetch(SHU + '/' + (_env('SHOPEE_SYNC_LOJA') || EMPRESA) + '/interno/margem-pedidos?k=' + encodeURIComponent(SHK) + '&order_sns=' + encodeURIComponent(fatia.map(v => v.numero_loja).join(',')));
            const dSh = await rSh.json().catch(() => null);
            const lst = (dSh && (dSh.pedidos || dSh.data)) || null;
            if (lst) {
              const porSn2 = Array.isArray(lst) ? Object.fromEntries(lst.map(x => [String(x.order_sn), x])) : lst;
              for (const v of fatia) {
                const pS2 = porSn2[String(v.numero_loja)];
                if (pS2) checados++; else shFalhas++;
                if (pS2 && /cancel/i.test(String(pS2.order_status || ''))) { v.situacao = 'Cancelado na Shopee'; v.cancelado_mkt = 1; cancelados.push(v.numero); }
              }
            } else shFalhas += fatia.length;
          } catch (e) { shFalhas += fatia.length; }
        }
      }
      /* ═══ 21/08 — TIKTOK ENTRA NA VARREDURA ══════════════════════════════════════════════
         O Diego cobrou a regra: "cancelada não deve nem aparecer lá. tem q bater qtdade igual o
         análise de vendas e em todos períodos". A varredura só olhava ML e Shopee — cancelamento
         de TikTok ficava no histórico e entrava em TODO card (mapa, margem, contagem). É o canal
         de maior volume depois do ML (4.483 pedidos no ano da Girassol), então era o maior risco.
         NÃO gasto chamada de API: a coleta financeira já guarda, por pedido, os tipos de
         transação vistos. Quando o TikTok devolve a tarifa (`tarifa_devolvida > 0`) ou registra
         transação de reembolso, é cancelamento ou devolução — e a venda não deve ser contada.
         Amazon e Olist ficam de fora por não termos API deles; registrado, em vez de fingir
         cobertura. Magalu depende de o serviço dela expor o status — próxima etapa. */
      const alvoTK = noPeriodo.filter(v => String(v.marketplace || '').toLowerCase() === 'tiktok');
      /* Codex (revisão geral): se o cache financeiro do TikTok não abrir, o laço era pulado em
         silêncio e a resposta AINDA dizia que o TikTok foi checado — a mesma família de engano
         que perseguimos o dia todo (afirmar cobertura que não se tem). Sem pedido do canal no
         período, não há o que checar e segue verdadeiro. */
      let tiktokDisponivel = alvoTK.length === 0;
      let tkComRegistro = 0, tkSemRegistro = 0;   // cobertura por PEDIDO, não por arquivo
      if (alvoTK.length) {
        try {
          /* Codex (P1 x2): a coleta do TikTok grava em `/data` (TIKTOK_CACHE_DIR), NÃO no CACHE_DIR
             desta empresa — com o padrão, o arquivo nunca era encontrado e o TikTok era pulado em
             silêncio, enquanto a resposta anunciava que tinha sido checado. E o nome traz a LOJA:
             usar 'amb' na Girassol lia o arquivo da outra empresa (ou nenhum). */
          const fTK = path.join(process.env.TIKTOK_CACHE_DIR || '/data', '_tiktok_financeiro_' + EMPRESA + '.json');
          const gTK = readJson(fTK, null);
          const peds = (gTK && gTK.pedidos && typeof gTK.pedidos === 'object') ? gTK.pedidos : null;
          if (peds) {
            /* Codex (P1, r2): abrir o arquivo NÃO é o mesmo que ter o pedido dentro dele. O cache
               nasce dos extratos, então pedido recente ainda não está lá e caía no `continue`
               silencioso — e a resposta seguia dizendo que o TikTok foi checado, justo quando os
               pedidos que faltam são os que mais importam. Cobertura é por PEDIDO, não por arquivo. */
            for (const v of alvoTK) {
              const sn = String(v.numero_loja || '').trim();
              const reg = sn && peds[sn];
              if (!reg) { tkSemRegistro++; continue; }   // sem financeiro ainda: não afirmo nada sobre ele
              tkComRegistro++;
              checados++;
              /* ═══ Codex (P1): DEVOLUÇÃO PARCIAL NÃO É CANCELAMENTO ═══════════════════════════
                 Pedido com 3 itens em que o cliente devolveu 1 registra tarifa devolvida e transação
                 de REFUND igual a uma reversão total. Do jeito que eu tinha feito, a venda INTEIRA
                 sairia do histórico — incluindo o que o cliente ficou. Apagar faturamento real é
                 pior que deixar um cancelado contado, então aqui só passa evidência de reversão
                 TOTAL: o repasse líquido do pedido zerou (ou virou negativo). Devolução parcial
                 deixa repasse positivo e não entra. */
              /* Codex (P1, rodada 2): num reembolso normal a coleta MANTÉM o `repasse` original
                 positivo e acumula o estorno em `ajustes_depois` — então "repasse <= 0" nunca
                 acontecia e nenhum pedido reembolsado era pego. O líquido é a SOMA dos dois.
                 (Isso apareceu no meu próprio teste como `custo_atual_bling: null` e eu não
                 questionei; o valor inesperado ERA o sintoma.) */
              const receita = Number(reg.receita || 0);
              const repBruto = Number(reg.repasse != null ? reg.repasse : NaN);
              const liquido = isFinite(repBruto) ? (repBruto + Number(reg.ajustes_depois || 0)) : NaN;
              const estornou = Number(reg.tarifa_devolvida || 0) > 0;
              const zerou = isFinite(liquido) && receita > 0 && liquido <= 0.01;
              if (estornou && zerou) {
                v.situacao = 'Cancelado no TikTok'; v.cancelado_mkt = 1; cancelados.push(v.numero);
              }
            }
          }
        } catch (e) {}
      }
      /* só posso dizer que o canal foi checado se TODO pedido dele tinha registro financeiro. */
      if (alvoTK.length) tiktokDisponivel = (tkComRegistro > 0 && tkSemRegistro === 0);
      try { writeJson(FS, atualS); } catch (e) {}
      // marca também nos CONFERIDOS (pedidos já bipados) — é de lá que o dashboard monta a linha
      if (cancelados.length) {
        try {
          const confM = readJson(CONFERIDOS_FILE, {});
          const alvo = new Set(cancelados.map(x => String(x)));
          let mex = 0;
          for (const k of Object.keys(confM)) { const c = confM[k]; if (c && alvo.has(String(c.numero))) { c.cancelado = 1; mex++; } }
          if (mex) writeJson(CONFERIDOS_FILE, confM);
        } catch (e) {}
      }
      /* 26/12: canal só entra em `sem_cobertura` quando tem venda dele no período (sem venda não há o que conferir); os que esta
         conferência não olha (Magalu, Amazon, Madeira…) saem da própria lista de vendas, não de uma relação fixa */
      const naoOlha = [...new Set(noPeriodo.map(v => String(v.marketplace || 'outro').toLowerCase()))].filter(c => !['ml', 'mercadolivre', 'shopee', 'tiktok'].includes(c));
      const semCobertura = [].concat(mlFalhas === 0 ? [] : ['ml'], shFalhas === 0 ? [] : ['shopee'], tiktokDisponivel ? [] : ['tiktok'], naoOlha);
      json(res, 200, { ok: true, checados, cancelados_agora: cancelados.length, numeros: cancelados.slice(0, 30),
        canais_checados: [].concat(mlFalhas === 0 ? ['ml'] : [], shFalhas === 0 ? ['shopee'] : [], tiktokDisponivel ? ['tiktok'] : []),
        sem_cobertura: semCobertura, aviso_canais: AVISO.fraseCanais(semCobertura) || null,
        ml_nao_verificados: mlFalhas, shopee_nao_verificados: shFalhas,
        tiktok_pedidos: alvoTK.length, tiktok_com_financeiro: tkComRegistro, tiktok_sem_financeiro: tkSemRegistro,
        aviso_tiktok: tiktokDisponivel ? null
          : (tkComRegistro || tkSemRegistro)
            ? (tkSemRegistro + ' de ' + alvoTK.length + ' pedido(s) do TikTok ainda nao tem financeiro (venda recente) — nao foram verificados')
            : 'cache financeiro do TikTok indisponivel; nenhum pedido TikTok foi verificado' });
      return true;
    }

    // COMPLETAR DETALHES do período que o dashboard está mostrando (SKU/qtd/taxas dos ainda não bipados).
    // Uso: /amb-checkout-offline/completar-detalhes?de=YYYY-MM-DD&ate=YYYY-MM-DD
    // Processa um lote curto e devolve quantos faltam — o dashboard chama em sequência até zerar.

    /* ─── /produto-fotos ────────────────────────────────────────── */

    /* --- /produto-fotos: PEÇA ÚNICA (lib/checkout/rotas-painel-produto-fotos) — a mesma da AMB e da Girassol --- */
    if (await _rotaFotos(req, res, urlObj, method, p)) return true;

    // 🛒 CAÇA DA MAGALU — dispara pra um período (?de=&ate=) ou vê o status (?status=1)

    /* ═══ BLOCO 3 (02/10) — mais dez rotas ═══
       A medição corrigiu meu número: faltavam 36 rotas na GOOD, não 13. Estas dez saem da AMB
       com o mesmo tratamento do bloco 2 — banco, token e envs parametrizados — e as amarras
       de cada uma foram medidas ANTES de extrair, não descobertas no teste. */
    /* ─── /varrer-cancelados ────────────────────────────────────── */

    if (method === 'GET' && p === (PREFIXO + '/varrer-cancelados')) {
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      if (!varrerCancelados) return semPeca(res, 'varrerCancelados');
      const kV = lerChaveAdmin(req, urlObj);
      const sV = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kV === process.env.ADMIN_KEY) || (sV && ehAdmin(sV)))) { json(res, 404, { error: 'not found' }); return true; }
      const dV = Number((urlObj.searchParams && urlObj.searchParams.get('dias')) || 45);
      varrerCancelados(dV, EMPRESA).catch(e => console.log('[CANCEL] \u2717 ' + e.message));
      json(res, 202, { ok: true, msg: 'varrendo cancelados em background', dias: dV, status: (PREFIXO + '/varrer-cancelados-status') });
      return true;
    }

    /* ─── /varrer-cancelados-status ─────────────────────────────── */

    /* Codex #573: repetia a condição do disparo. O original devolve o estado da varredura. */
    if (method === 'GET' && p === (PREFIXO + '/varrer-cancelados-status')) {
      /* 11/11 (auditoria do acesso do estoquista): só ADMIN (chave ou sessão de admin) — antes qualquer operador logado alcançava pelo endereço */
      { const kVC = lerChaveAdmin(req, urlObj), sVC = validarSessao(req.headers['cookie']);
        if (!((process.env.ADMIN_KEY && kVC === process.env.ADMIN_KEY) || (sVC && typeof ehAdmin === 'function' && ehAdmin(sVC)))) { json(res, 404, { error: 'not found' }); return true; } }
      if (typeof estadoCancelados !== 'function') return semPeca(res, 'estadoCancelados');
      json(res, 200, { ok: true, status: estadoCancelados(), situacoes_descobertas: typeof sitCancel === 'function' ? sitCancel() : null }); return true;
    }

    /* ─── /sku-orfaos ───────────────────────────────────────────── */

    if (method === 'GET' && p === (PREFIXO + '/sku-orfaos')) {
      if (!blingGet) return semPeca(res, 'blingGet');
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      if (!supaReq) return semPeca(res, 'supaReq');
      if (!_backfill) return semPeca(res, '_backfill');
      if (!dataISO) return semPeca(res, 'dataISO');
      const kO = lerChaveAdmin(req, urlObj);
      const sO = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kO === process.env.ADMIN_KEY) || (sO && ehAdmin(sO)))) { json(res, 404, { error: 'not found' }); return true; }
      const hojeO = dataISO(new Date());
      const deO = String(urlObj.searchParams.get('de') || (hojeO.slice(0, 4) + '-01-01')).slice(0, 10);
      const ateO = String(urlObj.searchParams.get('ate') || hojeO).slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(deO) || !/^\d{4}-\d{2}-\d{2}$/.test(ateO)) { json(res, 400, { ok: false, erro: 'datas em AAAA-MM-DD' }); return true; }
      // Codex PR#62 (P2): data inexistente (2026-02-31) ou período invertido passavam no formato,
      // o banco devolvia vazio e a rota reportava "0 órfãos" — conclusão errada com cara de certa.
      const validaD = s => { const d0 = new Date(s + 'T00:00:00Z'); return !isNaN(d0.getTime()) && d0.toISOString().slice(0, 10) === s; };
      if (!validaD(deO) || !validaD(ateO)) { json(res, 400, { ok: false, erro: 'data inexistente no calendário' }); return true; }
      if (deO > ateO) { json(res, 400, { ok: false, erro: 'período invertido: de (' + deO + ') é depois de ate (' + ateO + ')' }); return true; }
      // Codex PR#62 (P1): o backfill APAGA e regrava o período em lotes de 200. Ler com
      // limit/offset durante isso devolve total misturado (e uma página curta no meio faria a
      // rota jurar que terminou). Enquanto ele roda, a medição não acontece.
      if (_backfill && _backfill.rodando) { json(res, 409, { ok: false, erro: 'backfill do histórico rodando agora (' + (_backfill.de || '?') + ' a ' + (_backfill.ate || '?') + ') — a leitura sairia misturada; tente de novo quando terminar' }); return true; }
      const outO = { ok: true, de: deO, ate: ateO, catalogo: 0, skus_no_historico: 0, orfaos: 0, faturamento_orfao: 0, amostra: [], erros: [] };
      // 1) catálogo completo do Bling → mapa codigo → id (é o produto_id que não muda no rename)
      const porCodigo = {};
      let catalogoCompleto = false;
      const TETO_PG = 200;   // 20 mil produtos; se bater, é medição inválida, não fim de lista
      try {
        for (let pg = 1; pg <= TETO_PG; pg++) {
          const rc = await blingGet('/produtos?pagina=' + pg + '&limite=100&criterio=2');
          // Codex PR#62 (P1): blingGet devolve { ok:false } em vez de lançar — tratar isso como
          // página vazia encerrava o laço em silêncio e TODO SKU das páginas seguintes viraria
          // "órfão". Falhou = aborta a medição.
          if (!rc || !rc.ok) { outO.ok = false; outO.erro = 'catálogo incompleto: a página ' + pg + ' do Bling falhou — medição abortada (sem o catálogo inteiro, SKU existente vira falso órfão)'; json(res, 200, outO); return true; }
          const lote = (rc.data && rc.data.data) || [];
          for (const pr of lote) { const cd = String(pr.codigo || '').trim(); if (cd) porCodigo[cd] = pr.id; }
          outO.catalogo = Object.keys(porCodigo).length;
          if (lote.length < 100) { catalogoCompleto = true; break; }   // página curta = fim de verdade
          await new Promise(r0 => setTimeout(r0, 250));
        }
      } catch (e) { outO.ok = false; outO.erro = 'catálogo: ' + String(e.message || e).slice(0, 140); json(res, 200, outO); return true; }
      // Codex PR#62 (P1): teto batido com página cheia = tem produto que não foi lido
      if (!catalogoCompleto) { outO.ok = false; outO.erro = 'catálogo maior que ' + (TETO_PG * 100) + ' produtos — aumente o teto; medição abortada pra não inventar órfão'; json(res, 200, outO); return true; }
      if (!outO.catalogo) { outO.ok = false; outO.erro = 'catálogo vazio — não dá pra medir órfão sem ele'; json(res, 200, outO); return true; }
      // 2) SKUs do histórico no período, com faturamento e unidades por SKU
      const porSkuO = {};
      let historicoCompleto = false;
      const TETO_LINHAS = 300000;
      let ultimoId = 0;
      try {
        for (let lidas = 0; lidas < TETO_LINHAS; lidas += 1000) {
          // Codex PR#62 (P1, 2 rodadas): OFFSET é frágil aqui — o backfill, a caça da Magalu e a
          // varredura de cancelados APAGAM linhas do histórico, e cada linha apagada desloca os
          // offsets seguintes, fazendo a leitura PULAR registros. Paginar por CHAVE (id > último
          // lido) é imune a isso: nada se desloca, só o que foi apagado deixa de aparecer.
          const q = 'vendas_historico?empresa=eq.' + EMPRESA + '&data_venda=gte.' + deO + '&data_venda=lte.' + ateO +
                    '&id=gt.' + ultimoId + '&select=id,sku,quantidade,valor_produto,canal&order=id.asc&limit=1000';
          const rr = await supaReq(EMPRESA, 'GET', q, null);
          if (!rr.ok) { outO.ok = false; outO.erro = 'histórico incompleto: Supabase HTTP ' + rr.status + ' — medição abortada'; json(res, 200, outO); return true; }
          // Codex PR#62 (P2): corpo inválido com HTTP 200 (resposta truncada) virava array vazio
          // e o laço tratava como fim — resultado parcial com cara de completo. Agora aborta.
          let arr = null;
          try { arr = JSON.parse(rr.body || 'null'); } catch (e) { arr = null; }
          if (!Array.isArray(arr)) { outO.ok = false; outO.erro = 'histórico: resposta do Supabase ilegível (JSON inválido) — medição abortada'; json(res, 200, outO); return true; }
          for (const l of arr) { const idL = Number(l && l.id) || 0; if (idL > ultimoId) ultimoId = idL; }
          for (const l of arr) {
            const sk = String((l && l.sku) || '').trim();
            if (!sk) continue;
            if (!porSkuO[sk]) porSkuO[sk] = { sku: sk, un: 0, fat: 0, canais: {} };
            porSkuO[sk].un += Number(l.quantidade) || 0;
            porSkuO[sk].fat += Number(l.valor_produto) || 0;
            const cn = String(l.canal || '?'); porSkuO[sk].canais[cn] = (porSkuO[sk].canais[cn] || 0) + 1;
          }
          if (arr.length < 1000) { historicoCompleto = true; break; }
        }
      } catch (e) { outO.ok = false; outO.erro = 'histórico: ' + String(e.message || e).slice(0, 140); json(res, 200, outO); return true; }
      // Codex PR#62 (P2): parar no teto com página cheia subestimaria o impacto — que é
      // justamente o que esta rota existe pra medir.
      if (!historicoCompleto) { outO.ok = false; outO.erro = 'período com mais de ' + TETO_LINHAS + ' linhas — reduza o intervalo; medição abortada pra não subestimar o impacto'; json(res, 200, outO); return true; }
      // 3) cruza: SKU do histórico que não existe mais no catálogo = órfão do rename
      // se o backfill entrou DURANTE a leitura, o que foi lido já não é confiável
      if (_backfill && _backfill.rodando) { json(res, 409, { ok: false, erro: 'backfill começou durante a leitura — medição descartada; rode de novo depois' }); return true; }
      const listaO = Object.values(porSkuO);
      outO.skus_no_historico = listaO.length;
      const orfaos = listaO.filter(x => porCodigo[x.sku] === undefined).sort((a, b) => b.fat - a.fat);
      outO.orfaos = orfaos.length;
      outO.faturamento_orfao = Math.round(orfaos.reduce((s, x) => s + x.fat, 0) * 100) / 100;
      outO.amostra = orfaos.slice(0, 30).map(x => ({ sku: x.sku, unidades: x.un, faturamento: Math.round(x.fat * 100) / 100, canais: Object.keys(x.canais).join(',') }));
      json(res, 200, outO);
      return true;
    }

    // MAGALU-DEBUG (13/08) — a caça devolveu sem_no_bling 116/116 DUAS vezes (procurando pelo
    // `code` e depois pelo `id` UUID). Antes de chutar uma terceira chave, esta rota mostra o
    // que CADA LADO tem de verdade num dia: os pedidos da Magalu (code + id) e o que a listagem
    // do Bling devolve (quantos, que datas, e os numeroLoja crus). Só leitura.

    /* ─── /reaplicar-custo ──────────────────────────────────────── */

    if (method === 'GET' && p === (PREFIXO + '/reaplicar-custo')) {
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      /* Codex #573: `_rotaDeParaSku` NÃO é exigida aqui — esta rota nunca a chama.
         Codex #575: `estadoReapCusto` e `reaplicarCusto` SIM — a GOOD não injeta nenhuma das duas
         e a rota as chama sem checar (TypeError em vez de semPeca). */
      if (!estadoReapCusto) return semPeca(res, 'estadoReapCusto');
      if (!reaplicarCusto) return semPeca(res, 'reaplicarCusto');
      const kC = lerChaveAdmin(req, urlObj);
      const sC = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kC === process.env.ADMIN_KEY) || (sC && ehAdmin(sC)))) { json(res, 404, { error: 'not found' }); return true; }
      const _estC = estadoReapCusto();
      if (urlObj.searchParams.get('status')) { json(res, 200, { ok: true, estado: _estC }); return true; }
      if (_estC.rodando) { json(res, 200, { ok: true, ja_rodando: true, estado: _estC }); return true; }
      const deC = String(urlObj.searchParams.get('de') || '').slice(0, 10);
      const ateC = String(urlObj.searchParams.get('ate') || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(deC) || !/^\d{4}-\d{2}-\d{2}$/.test(ateC)) { json(res, 400, { ok: false, erro: 'passe &de=AAAA-MM-DD&ate=AAAA-MM-DD' }); return true; }
      if (deC > ateC) { json(res, 400, { ok: false, erro: 'período invertido' }); return true; }
      const _dataOk = t => { const d9 = new Date(t + 'T12:00:00-03:00'); return !isNaN(d9) && d9.toISOString().slice(0, 10) === t; };
      if (!_dataOk(deC) || !_dataOk(ateC)) { json(res, 400, { ok: false, erro: 'data inexistente no calendário' }); return true; }
      const simularC = urlObj.searchParams.get('simular') === '1';
      if (simularC) { const r9 = await reaplicarCusto(deC, ateC, EMPRESA, { simular: true }); json(res, 200, { ok: true, simulacao: true, resultado: r9 }); return true; }
      reaplicarCusto(deC, ateC, EMPRESA, {}).catch(() => {});
      json(res, 200, { ok: true, iniciado: true, de: deC, ate: ateC, mensagem: 'reaplicando custo em background — ?status=1 p/ acompanhar', acompanhe: _urlStatus(req, (PREFIXO + '/reaplicar-custo'), '', kC) });
      return true;
    }
    /* ═══ 21/08 — CUSTOS MANUAIS: tela + gravação (pedido do Diego) ═══════════════════════
    GET  /amb-checkout-offline/custos-manuais        → tela (colar do Excel ou subir CSV)
    POST /amb-checkout-offline/custos-manuais        → grava {texto} ou {itens}
    GET  /amb-checkout-offline/custos-manuais?lista=1 → o que está gravado hoje
    A regra é a que ele definiu: o manual só vale onde o BLING não tem custo. */
    /* ─── /custo-historico: é das rotas comuns (lib/checkout/rotas-comuns) — ver ROTAS_DAS_PECAS ─── */

    /* ═══ 21/08 — DE-PARA MANUAL: rota (o card consome) ═══════════════════════════════════
    GET  /amb-checkout-offline/sku-depara-manual            → lista os pares declarados
    GET  /amb-checkout-offline/sku-depara-manual?sugerir=464 → candidatos no catálogo (só sugestão)
    POST /amb-checkout-offline/sku-depara-manual {de,para}   → declara o par
    POST /amb-checkout-offline/sku-depara-manual {apagar}    → remove
    Pro caso do "464"/"465", que não têm produto_id e o Bling não consegue ligar sozinho. */
    /* 13/09 — fatia 8 da desduplicação: a rota do de-para de SKU (129 linhas) era igual nas
       duas empresas, mudando só o prefixo. Foi pra lib/checkout/rota-depara-sku.js, que
       guarda as travas aprendidas em revisão — apagar remove TODAS as variantes de grafia,
       e declarar um par recusa ciclo. Duas cópias dessas regras eram duas chances de uma
       divergir da outra. */
    /* ⚠️ esta é chamada DIRETO, fora de um bloco `if (method…)` — por isso minha varredura de
       guardas não a enxergou e o teste pegou com `_rotaDeParaSku is not a function`. Empresa que
       não passa a peça simplesmente não tem esta rota, e segue para as próprias. */
    if (_rotaDeParaSku && await _rotaDeParaSku(req, res, urlObj, method, p)) return true;

    /* 10/11 (plano, Fase 3 4d): /produto-cru — o produto como o Bling devolve (diagnóstico). Girassol e AMB tinham cópia; a da
       AMB era MAIOR (?midia=1 guarda as imagens) — é ela que vem pra cá, e a GOOD GANHA a rota. */
    if (method === 'GET' && p === (PREFIXO + '/produto-cru')) {
      if (!blingGet) return semPeca(res, 'blingGet');
      const kPr = lerChaveAdmin(req, urlObj);
      const sPr = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kPr === process.env.ADMIN_KEY) || (sPr && ehAdmin(sPr)))) { json(res, 404, { error: 'not found' }); return true; }
      const idP = String((urlObj.searchParams && urlObj.searchParams.get('id')) || '').replace(/\D/g, '');
      if (!idP) { json(res, 400, { ok: false, erro: 'passe &id= (o número que aparece na URL do produto no Bling)' }); return true; }
      try {
        const r = await blingGet('/produtos/' + idP);
        const d = (r && r.data && r.data.data) || null;
        // b125: a descrição do produto é um HTML gigante e comia todo o espaço da
        // resposta — o `fornecedor`, que é o que interessa, ficava depois do corte.
        // Agora as descrições saem antes de serializar.
        const magro = d ? Object.assign({}, d) : null;
        // 11/08: com &midia=1 a mídia FICA (era justamente ela que estava sendo apagada,
        // e é o que preciso ver pra descobrir por que a foto do kit não vem).
        const querMidia = !!(urlObj.searchParams && urlObj.searchParams.get('midia'));
        if (magro) { delete magro.descricaoCurta; delete magro.descricaoComplementar; delete magro.observacoes; if (!querMidia) delete magro.midia; }
        json(res, 200, {
          ok: !!d, id: idP, status: r && r.status,
          tem_fornecedores: !!(d && (d.fornecedores || d.fornecedor)),
          campos_do_topo: d ? Object.keys(d) : null,
          fornecedor: (d && (d.fornecedores || d.fornecedor)) || null,   // o que interessa, já separado
          estrutura: (d && d.estrutura) || null,
          resposta_crua_sem_descricao: magro ? JSON.stringify(magro).slice(0, 6000) : null,
          leia: 'se o campo "fornecedor" vier com o código do fornecedor, dá pra varrer o catálogo inteiro e achar todo SKU cujo código no fornecedor não bate com o próprio SKU.'
        });
      } catch (e) { json(res, 500, { ok: false, erro: String((e && e.message) || e) }); }
      return true;
    }
    /* 10/11 (plano, Fase 3 4d): /buscar-pedido — o pedido do Bling pelo número da loja (com a NF). Era igual na peça do
       histórico (que a Girassol usava), na cópia da AMB e na da GOOD; agora mora só aqui. */
    if (method === 'GET' && p === (PREFIXO + '/buscar-pedido')) {
      if (!blingGet) return semPeca(res, 'blingGet');
      if (!detalhePedido) return semPeca(res, 'detalhePedido');
      if (!nfDoPedido) return semPeca(res, 'nfDoPedido');
      const q = String(urlObj.searchParams.get('q') || '').trim();
      if (!q) { json(res, 400, { ok: false, erro: 'use ?q=NUMERO' }); return true; }
      let ids = [], via = null;
      // 1) tenta filtrar por número — e confiro no código (caso o Bling ignore o filtro, igual no /nfe)
      const r1 = await blingGet(`/pedidos/vendas?numero=${encodeURIComponent(q)}&limite=20`);
      if (r1.ok && r1.data && Array.isArray(r1.data.data)) {
        const match = r1.data.data.filter(p => String(p.numero) === String(q));
        if (match.length) { ids = match.map(p => p.id); via = 'numero'; }
      }
      // 2) fallback: trata q como ID interno do Bling
      if (!ids.length) {
        const r2 = await blingGet(`/pedidos/vendas/${encodeURIComponent(q)}`);
        if (r2.ok && r2.data && r2.data.data && String(r2.data.data.id) === String(q)) { ids = [r2.data.data.id]; via = 'id'; }
      }
      const pedidos = [];
      for (const id of ids.slice(0, 10)) {
        const det = await detalhePedido(id);
        if (!det) continue;
        const nf = await nfDoPedido(id);
        pedidos.push({
          id: det.id,
          numero: det.numero || null,
          data: det.data || null,
          situacao_id: (det.situacao && (det.situacao.id || det.situacao)) || null,
          cliente: (det.contato && det.contato.nome) || '',
          total: det.total || null,
          loja_id: (det.loja && det.loja.id) || null,
          itens: Array.isArray(det.itens) ? det.itens.map(it => ({ descricao: it.descricao || (it.produto && it.produto.nome) || '', sku: it.codigo || (it.produto && it.produto.codigo) || '', qtd: it.quantidade || 0 })) : [],
          nf: nf ? { id: nf.id, numero: nf.numero, chave: nf.chave } : null
        });
        await sleep(PAUSA_MS);
      }
      // também busca NOTAS FISCAIS por número (a NF tem numeração própria, diferente do pedido)
      const notas = [];
      const rnf = await blingGet(`/nfe?numero=${encodeURIComponent(q)}&limite=10`);
      if (rnf.ok && rnf.data && Array.isArray(rnf.data.data)) {
        for (const n of rnf.data.data.filter(x => String(x.numero) === String(q)).slice(0, 10)) {
          notas.push({
            id: n.id,
            numero: n.numero,
            chave: n.chaveAcesso || n.chave || null,
            cliente: (n.contato && n.contato.nome) || '',
            situacao_id: (n.situacao && (n.situacao.id || n.situacao)) || null,
            data: n.dataEmissao || n.data || null,
            valor: n.valorNota || n.valor || null
          });
        }
      }
      json(res, 200, { ok: pedidos.length > 0 || notas.length > 0, via, q, pedidos, notas });
      return true;
    }
    /* 11/11 (plano, Fase 3 4d): /etiqueta-diag — DIAGNÓSTICO DE ETIQUETA. Só a GOOD tinha (14/08, caso da Amazon: pedido
       "sem etiqueta" no checkout com a etiqueta existindo no Bling). Mostra a RESPOSTA CRUA da API de etiquetas do Bling nos
       dois formatos, baixa o arquivo pra ver o que vem (PDF, ZPL, PNG, ZIP), o que está no cache do pedido e, com &salvar=1,
       grava a etiqueta agora. Vem pra cá e a Girassol e a AMB GANHAM — cada uma com o Bling, o cache e o manifesto DELA.
       Uso: GET /<checkout>/etiqueta-diag?id=<id do pedido no Bling>&k=ADMIN_KEY */
    if (method === 'GET' && p === (PREFIXO + '/etiqueta-diag')) {
      if (!blingGet) return semPeca(res, 'blingGet');
      if (!baixarEtiquetaPDF) return semPeca(res, 'baixarEtiquetaPDF');
      if (!MANIFEST_FILE) return semPeca(res, 'MANIFEST_FILE');
      if (!salvarManifest) return semPeca(res, 'salvarManifest');
      if (!ensureDir) return semPeca(res, 'ensureDir');
      const kE = lerChaveAdmin(req, urlObj);
      const sE = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kE === process.env.ADMIN_KEY) || (sE && ehAdmin(sE)))) { json(res, 404, { error: 'not found' }); return true; }
      const idE = String(urlObj.searchParams.get('id') || '').replace(/\D/g, '');
      if (!idE) { json(res, 400, { ok: false, erro: 'use ?id=<id do pedido no Bling>&k=ADMIN_KEY' }); return true; }
      const out = { ok: true, id_bling: idE, formatos: [], pedido: null, leia: 'link null nos dois formatos = o Bling NAO expoe essa etiqueta pela API (caso tipico de logistica do proprio marketplace). Link presente = falha nossa no download.' };
      for (const fmt of ['ZPL', 'PDF']) {
        try {
          const r = await blingGet('/logisticas/etiquetas?formato=' + fmt + '&idsVendas[]=' + idE);
          const item = r && r.ok && r.data && r.data.data && r.data.data[0];
          const linha = { formato: fmt, http_ok: !!(r && r.ok), tem_item: !!item, tem_link: !!(item && item.link) };
          if (item) { linha.campos = Object.keys(item).slice(0, 12); linha.link_comeca_com = String(item.link || '').slice(0, 60) || null; }
          // 14/08 — o Bling DEVOLVE link nos dois formatos (medido no pedido 26599886380 da
          // Amazon), então a etiqueta não chegar ao checkout é problema no DOWNLOAD, não na
          // API. Aqui o arquivo é realmente baixado pra ver o que vem: status, content-type,
          // tamanho e os primeiros bytes. `baixarEtiquetaPDF` só aceita arquivo começando em
          // %PDF — se a Amazon servir PNG/ZIP/outro, ele devolve null em silêncio.
          if (item && item.link) {
            try {
              const rf = await fetch(item.link);
              const buf = Buffer.from(await rf.arrayBuffer());
              linha.download = {
                http: rf.status,
                content_type: (rf.headers && rf.headers.get && rf.headers.get('content-type')) || null,
                bytes: buf.length,
                comeca_com: buf.slice(0, 8).toString('latin1').replace(/[^\x20-\x7e]/g, '.'),
                hex: buf.slice(0, 8).toString('hex'),
                eh_pdf: buf.slice(0, 4).toString('latin1') === '%PDF',
                eh_zpl: buf.slice(0, 400).toString('latin1').indexOf('^XA') >= 0,
                eh_png: buf.slice(1, 4).toString('latin1') === 'PNG',
                eh_zip: buf.slice(0, 2).toString('latin1') === 'PK'
              };
            } catch (e) { linha.download = { erro: String(e.message || e).slice(0, 160) }; }
          }
          if (r && !r.ok) linha.erro = String((r.data && (r.data.error || r.data.message)) || ('HTTP ' + (r.status || '?'))).slice(0, 200);
          out.formatos.push(linha);
        } catch (e) { out.formatos.push({ formato: fmt, erro: String(e.message || e).slice(0, 160) }); }
        await new Promise(r0 => setTimeout(r0, 400));
      }
      // 14/08 — o Bling devolve o link e o arquivo é um ZIP (corrigido no #79), mas a IMPRESSÃO
      // lê `etiqueta.pdf` do cache do pedido: se o ciclo não passou por ele depois do conserto,
      // sai só a NF (foi o que aconteceu com o pedido 26599886380). Aqui mostro o que está no
      // cache e, com &salvar=1, gravo a etiqueta AGORA — sem esperar o próximo ciclo.
      try {
        const dirD = pathx.join(CACHE_DIR, String(idE));
        const temZpl = fsx.existsSync(pathx.join(dirD, 'etiqueta.zpl'));
        const temPdf = fsx.existsSync(pathx.join(dirD, 'etiqueta.pdf'));
        const snapD = readJson(pathx.join(dirD, 'pedido.json'), null);
        out.cache = { pasta_existe: fsx.existsSync(dirD), etiqueta_zpl: temZpl, etiqueta_pdf: temPdf,
          danfe_pdf: fsx.existsSync(pathx.join(dirD, 'danfe.pdf')),
          manifesto_tem_etiqueta: !!(snapD && snapD.tem_etiqueta) };
        if (urlObj.searchParams.get('salvar') === '1' && !temPdf && !temZpl) {
          const pdfBuf = await baixarEtiquetaPDF(idE);
          if (pdfBuf && pdfBuf.length) {
            ensureDir(dirD);
            require('../escrita-atomica').gravarAtomico(pathx.join(dirD, 'etiqueta.pdf'), pdfBuf);
            if (snapD) { snapD.tem_etiqueta = true; writeJson(pathx.join(dirD, 'pedido.json'), snapD); }
            try {
              const man = readJson(MANIFEST_FILE, {});
              if (man[idE]) { man[idE].tem_etiqueta = true; salvarManifest(man); }
            } catch (e) {}
            out.cache.salvo_agora = true; out.cache.bytes = pdfBuf.length;
          } else { out.cache.salvo_agora = false; out.cache.motivo = 'baixarEtiquetaPDF devolveu vazio'; }
        }
      } catch (e) { out.cache = { erro: String(e.message || e).slice(0, 160) }; }
      // contexto do pedido: loja (define o marketplace no ciclo) e se há logística registrada
      try {
        const rp = await blingGet('/pedidos/vendas/' + idE);
        const det = (rp && rp.ok && rp.data && rp.data.data) || null;
        if (det) out.pedido = {
          numero: det.numero || null, loja_id: (det.loja && det.loja.id) || null,
          numero_loja: det.numeroPedidoLoja || det.numeroLoja || null,
          situacao: (det.situacao && det.situacao.id) || null,
          tem_transporte: !!det.transporte,
          transportador: (det.transporte && det.transporte.transportador && det.transporte.transportador.nome) || null,
          rastreio: (det.transporte && det.transporte.volumes && det.transporte.volumes[0] && det.transporte.volumes[0].codigoRastreamento) || null
        };
      } catch (e) { out.pedido = { erro: String(e.message || e).slice(0, 160) }; }
      json(res, 200, out);
      return true;
    }
    if (p === (PREFIXO + '/custos-manuais')) {
      const kM = lerChaveAdmin(req, urlObj);
      const sM = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kM === process.env.ADMIN_KEY) || (sM && ehAdmin(sM)))) { json(res, 404, { error: 'not found' }); return true; }

      if (method === 'GET' && urlObj.searchParams.get('lista') === '1') {
        const m = lerCustosManuais();
        const itens = Object.keys(m).sort().map(k => ({ sku: k, custo: m[k].custo, em: m[k].em || null }));
        json(res, 200, { ok: true, total: itens.length, itens });
        return true;
      }

      if (method === 'POST') {
        let corpo = '';
        await new Promise(r => { req.on('data', c => { corpo += c; if (corpo.length > 4e6) req.destroy(); }); req.on('end', r); req.on('error', r); });
        let body = {};
        try { body = JSON.parse(corpo || '{}'); } catch (e) { json(res, 400, { ok: false, erro: 'JSON inválido' }); return true; }
        const atual = lerCustosManuais();

        if (body.apagar) {                       // apagar um SKU ou todos
          if (body.apagar === '*') { gravarCustosManuais({}); json(res, 200, { ok: true, apagados: Object.keys(atual).length, total: 0 }); return true; }
          const k = String(body.apagar).trim();
          const tinha = !!atual[k];
          delete atual[k];
          gravarCustosManuais(atual);
          json(res, 200, { ok: true, apagado: tinha ? k : null, total: Object.keys(atual).length });
          return true;
        }

        /* Codex (P2): a rota DOCUMENTA {texto} ou {itens}, mas só lia body.texto — quem mandasse
           a forma estruturada recebia "nenhuma linha válida". Agora as duas funcionam. */
        let r;
        if (Array.isArray(body.itens)) {
          const itens = {}; const ignoradas = [];
          for (const it of body.itens) {
            const sku = String((it && it.sku) || '').trim();
            const custo = Number(it && it.custo);
            if (!sku || !isFinite(custo) || custo <= 0) { ignoradas.push(JSON.stringify(it || null).slice(0, 60)); continue; }
            itens[sku.toUpperCase()] = { custo: Math.round(custo * 10000) / 10000, sku, em: new Date().toISOString() };
          }
          r = { itens, ignoradas };
        } else {
          r = parsearCustosColados(body.texto || '');
        }
        const novos = Object.keys(r.itens).length;
        if (!novos) { json(res, 400, { ok: false, erro: 'nenhuma linha válida', ignoradas: r.ignoradas.slice(0, 20) }); return true; }
        /* substitui o que veio e mantém o resto — subir uma planilha parcial não apaga o antigo */
        for (const k of Object.keys(r.itens)) atual[k] = r.itens[k];
        gravarCustosManuais(atual);
        json(res, 200, { ok: true, gravados: novos, ignoradas: r.ignoradas.slice(0, 20), total: Object.keys(atual).length,
                         leia: 'o custo manual só vale onde o Bling não tem custo para o SKU' });
        return true;
      }

      if (method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(telaCustosManuais(NOME_EMPRESA, (PREFIXO + '')));
        return true;
      }
    }

    /* 12/09 — DISPARO MANUAL do custo diário. Antes só existia o relógio (23h, e a janela
       de recuperação até 6h), então não havia como TESTAR a rotina nem recuperar uma noite
       perdida sem esperar o dia seguinte. Dois cuidados: `dia` permite refazer um dia já
       carimbado (senão a rotina recusa na hora, que é o certo no automático), e a chamada
       avisa que vai consumir cota do Bling — a regra da casa é rotina pesada fora do
       horário do galpão. */

    /* ─── /reaplicar-imposto ────────────────────────────────────── */

    if (method === 'GET' && p === (PREFIXO + '/reaplicar-imposto')) {
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      if (!reaplicarImposto) return semPeca(res, 'reaplicarImposto');
      const kR = lerChaveAdmin(req, urlObj);
      const sR = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kR === process.env.ADMIN_KEY) || (sR && ehAdmin(sR)))) { json(res, 404, { error: 'not found' }); return true; }
      let mm = String((urlObj.searchParams && urlObj.searchParams.get('meses')) || '').trim();
      let lista;
      if (!mm || mm === 'todos') { const cfgT = readJson(path.join(CACHE_DIR, '_config-fiscal.json'), { aliquotas: {} });
                                   lista = Object.keys(cfgT.aliquotas || {}).filter(x => /^\d{4}-\d{2}$/.test(x)).sort(); }
      else lista = mm.split(',').map(x => x.trim()).filter(x => /^\d{4}-\d{2}$/.test(x));
      if (!lista.length) { json(res, 400, { ok: false, erro: 'informe ?meses=AAAA-MM,AAAA-MM ou ?meses=todos' }); return true; }
      reaplicarImposto(lista, EMPRESA).catch(e => console.log('[FISCAL] \u2717 ' + e.message));
      json(res, 202, { ok: true, msg: 'reaplicando imposto em background', meses: lista, status: (PREFIXO + '/reaplicar-status') });
      return true;
    }





    // STATUS NO MARKETPLACE: pergunta ao ML/Shopee se o pedido foi CANCELADO pelo cliente.
    // O Bling demora (ou não) pra refletir isso; o dashboard precisa mostrar cinza na hora.
    // Uso: /amb-checkout-offline/status-mkt?de=YYYY-MM-DD&ate=YYYY-MM-DD

    /* ─── /custo-diario ─────────────────────────────────────────── */

    if (method === 'GET' && p === (PREFIXO + '/custo-diario')) {
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      if (!custoDiario) return semPeca(res, 'custoDiario');
      if (!CUSTO_FILE_DIARIO) return semPeca(res, 'CUSTO_FILE_DIARIO');
      /* mesma porta da rota vizinha (lida no arquivo, não inventada): chave de admin na
         query OU sessão de admin no cookie; sem isso, 404 — o lint pegou meu chaveOk fantasma. */
      const kD = lerChaveAdmin(req, urlObj);
      const sessD = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kD === process.env.ADMIN_KEY) || (sessD && ehAdmin(sessD)))) { json(res, 404, { error: 'not found' }); return true; }
      const dia = String(urlObj.searchParams.get('dia') || '').trim();
      /* Codex #387 (P2): com o custo-sync em curso a rotina volta na hora e, FORA da janela
         automática, não há tick que re-tente — dizer 'iniciado' seria mentira. */
      if (_cst.rodando) { json(res, 409, { ok: false, erro: 'custo-sync em curso — tente de novo em alguns minutos (fora das 23h-6h não há tick automático que re-tente)' }); return true; }
      /* 14/09 — Codex P2: com a trava do PROCESSO (14/09), custoDiario() podia estar ocupado
         (a outra empresa, ou a tartaruga/6h desta mesma) e simplesmente devolver sem rodar
         nada — a resposta abaixo dizia "iniciado: true" do mesmo jeito, e fora da janela
         23h-6h nenhum tick automático re-tenta o pedido descartado. Checa a trava ANTES de
         chamar, mesma honestidade do _cst.rodando acima. */
      const _travaOcupadaD = travaPesada.quemEsta();
      if (_travaOcupadaD) { json(res, 409, { ok: false, erro: 'rotina pesada em curso (' + _travaOcupadaD.nome + ', há ' + _travaOcupadaD.ha_min + ' min) — tente de novo em alguns minutos (fora das 23h-6h não há tick automático que re-tente)' }); return true; }
      if (dia && /^\d{4}-\d{2}-\d{2}$/.test(dia)) {
        try {
          const c = readJson(CUSTO_FILE_DIARIO, {});
          if (c._custoDiarioDia === dia) { delete c._custoDiarioDia; require('../escrita-atomica').gravarAtomico(CUSTO_FILE_DIARIO, JSON.stringify(c)); }   /* 01/11 (Codex F11): gravação segura */
        } catch (e) {}
      }
      /* Codex #387 (P1): o dia pedido é IMPOSTO à rotina — antes ela derivava o dela e
         rodava outro dia, enquanto a resposta dizia que tinha refeito o pedido. */
      custoDiario(dia || undefined).catch(() => {});
      json(res, 200, {
        ok: true, iniciado: true,
        dia: dia || '(o padrão da rotina: ontem antes das 23h, hoje a partir das 23h)',
        aviso: 'roda em background e CONSOME COTA do Bling — evite no horário do galpão',
        /* Codex #387 (P2): caminho relativo e SEM chave — o link antigo trazia o host de
           produção fixo e o literal SUA_ADMIN_KEY, que não autentica ninguém. */
        acompanhe: (PREFIXO + '/custo-sync?status=1 (acrescente &k= com a sua chave)'),
      });
      return true;
    }

    /* ─── /canario-marketplaces: é do canário da empresa (lib/checkout/canario-empresa) — ver ROTAS_DAS_PECAS ─── */

    // ── DEVOLUÇÕES DO ML (14/08) — mesma lib da Girassol, empresa como parâmetro ──────
    // A busca do ML mistura devolução com reclamação e cancelamento; só `returns` conta.
    // SKU/valor vêm do PRÓPRIO pedido no ML (o histórico às vezes guarda o pack, não o order).

    /* ═══ BLOCO 4 (02/10) — mais dezenove rotas ═══
       Mesmo tratamento dos blocos 2 e 3. O token apareceu numa TERCEIRA forma aqui
       (`mlTM = require(...)`, guardado em variável) que meus regex não pegavam — por isso a
       varredura de amarras roda ANTES de juntar, e separa código de comentário: `AMBBKP_UN_FULL`
       dentro de uma MENSAGEM de erro é texto que o dono lê, não amarra. */
    /* ─── /backfill e /backfill-vendas ──────────────────────────── */
    /* 17/11 (montarCheckout, passo 22): a peça única lib/checkout/rota-backfill-periodo — a rota da fábrica e a PRÓPRIA da
       GOOD (/backfill-vendas) eram a mesma coisa; a peça é a união das duas (o bloco de antes daqui e o da GOOD estão em
       docs/HISTORICO-BACKFILL-PERIODO.md). Empresa sem as peças do backfill segue com o aviso de sempre. */
    if (require('./rota-backfill-periodo').atende(PREFIXO, method, p)) {
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      if (!_backfill) return semPeca(res, '_backfill');
      if (!backfillVendas) return semPeca(res, 'backfillVendas');
      if (!_rotaBackfillPeriodo) _rotaBackfillPeriodo = require('./rota-backfill-periodo').criar({ empresa: EMPRESA, prefixo: PREFIXO, nomeEmpresa: NOME_EMPRESA,
        json, lerChaveAdmin, validarSessao, ehAdmin, estado: _backfill, backfillVendas, canario: _canario });
      return _rotaBackfillPeriodo(req, res, urlObj, method, p);
    }
    /* ─── /nf-conserto-ensaio ───────────────────────────────────── */
    /* 18/11: o ENSAIO do conserto da NF que o ML recusa por endereço (lib/checkout/rota-nf-conserto) — só lê a nota no Bling
       e o envio da venda no ML, e diz o que o conserto faria. Nas três; o token do ML sai do contrato da empresa. */
    if (require('./rota-nf-conserto').atende(PREFIXO, method, p)) {
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      if (!blingGet) return semPeca(res, 'blingGet');
      /* 19/11: a etapa que CRIA a nota nova precisa da escrita no Bling e da pasta do cache (o registro que barra a 2ª nota); sem elas a rota de criar responde `sem_peca` e o ensaio segue igual */
      if (!_rotaNfConserto) _rotaNfConserto = require('./rota-nf-conserto').criar({ empresa: EMPRESA, prefixo: PREFIXO, json, lerChaveAdmin, validarSessao, ehAdmin, blingGet, blingWrite: cfg.pecas.blingWrite, cacheDir: CACHE_DIR });
      return _rotaNfConserto(req, res, urlObj, method, p);
    }

    /* ─── /nf-conserto-antigas (20/11): as notas RECUSADAS que ficaram pra trás depois do conserto — pendentes de cancelar
       (até 24 h) ou devolver; o checkout mostra pro admin. lib/checkout/rota-nf-conserto-antigas ─── */
    if (require('./rota-nf-conserto-antigas').atende(PREFIXO, method, p)) {
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      if (!_rotaNfAntigas) _rotaNfAntigas = require('./rota-nf-conserto-antigas').criar({ empresa: EMPRESA, prefixo: PREFIXO, json, lerChaveAdmin, validarSessao, ehAdmin, blingGet, cacheDir: CACHE_DIR });
      return _rotaNfAntigas(req, res, urlObj, method, p);
    }

    /* ─── /cancelados-tratar (26/11): a venda cancelada no marketplace ANTES da postagem, com NF emitida — o checkout avisa o
       admin, diz se cabe cancelar a nota (até 24 h) ou devolver, e move o pedido pra Cancelado no Bling quando a nota foi
       tratada. As duas pontas (fila sem conferência + cancelado sem sinal de envio) são conferidas de novo a cada ação.
       lib/checkout/rota-cancelados-tratar ─── */
    if (require('./rota-cancelados-tratar').atende(PREFIXO, method, p)) {
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      if (!blingGet) return semPeca(res, 'blingGet');
      if (!_contrato || !_contrato.tiktokConta) return semPeca(res, 'tiktokConta');
      if (!_rotaCancTratar) _rotaCancTratar = require('./rota-cancelados-tratar').criar({ empresa: EMPRESA, prefixo: PREFIXO, json, lerChaveAdmin, validarSessao, ehAdmin, blingGet,
        blingWrite: cfg.pecas.blingWrite, cacheDir: CACHE_DIR, tiktokConta: _contrato.tiktokConta,
        manifest: () => readJson(cfg.pecas.MANIFEST_FILE || pathx.join(CACHE_DIR, 'manifest.json'), {}), lerConferidos: () => readJson(CONFERIDOS_FILE, {}) });
      return _rotaCancTratar(req, res, urlObj, method, p);
    }

    /* ─── /cancelados-bling (27/11): o pedido que o BLING já cancelou (o marketplace cancelou e o Bling acompanhou) sai da
       fila do galpão — e a NF de venda fica autorizada, sem ninguém ver. Esta é a lista deles (só leitura; a vigia se renova
       sozinha, em segundo plano). lib/checkout/rota-cancelados-bling + lib/checkout/cancelados-bling-vigia ─── */
    if (require('./rota-cancelados-bling').atende(PREFIXO, method, p)) {
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      if (!blingGet) return semPeca(res, 'blingGet');
      if (!_rotaCancBling) _rotaCancBling = require('./rota-cancelados-bling').criar({ empresa: EMPRESA, prefixo: PREFIXO, json, lerChaveAdmin, validarSessao, ehAdmin,
        blingGet, cacheDir: CACHE_DIR, lerConferidos: () => readJson(CONFERIDOS_FILE, {}), tiktokConta: _contrato && _contrato.tiktokConta, garantirTokenML: garantirTokenML || undefined,
        expedicao: _expedicaoCanc,
        /* 29/11: "OK" nas observações do pedido na Shopee — pelo serviço dela (dono do token), com as variáveis da empresa */
        anotarShopee: (sn, texto) => require('./shopee-nota-pedido').anotar({ url: _env('SHOPEE_SYNC_URL') || process.env.SHOPEE_SYNC_URL || 'https://girassol-shopee-sync-organizar-envio.onrender.com',
          chave: _env('SHOPEE_SYNC_KEY') || process.env.SHOPEE_SYNC_KEY || '', loja: _env('SHOPEE_SYNC_LOJA') || EMPRESA, sn, texto }),
        garantirSitCancel: (bg) => require('./situacoes-cancelamento').garantirSitCancel(bg, EMPRESA),
        vigia: require('./cancelados-bling-vigia').criar({ empresa: EMPRESA, blingGet, cacheDir: CACHE_DIR, lojaMkt: LOJA_MKT, lerConferidos: () => readJson(CONFERIDOS_FILE, {}), expedicao: _expedicaoCanc || undefined,
          lerTratados: () => require('./rota-cancelados-tratar').idsTratados(CACHE_DIR),
          indiceDevolucoes: require('./devolucoes-indice').criar({ cacheDir: CACHE_DIR }),
          garantirSitCancel: (bg) => require('./situacoes-cancelamento').garantirSitCancel(bg, EMPRESA) }) });
      return _rotaCancBling(req, res, urlObj, method, p);
    }

    /* ─── /plano-compra/foto?sku= (20/11): a foto do produto pro navegador montar a planilha do Plano de Compra com a foto em
       cada linha (pedido do dono). Só o SKU entra; o endereço é o que o próprio plano guardou — lib/checkout/rota-plano-foto ─── */
    if (require('./rota-plano-foto').atende(PREFIXO, method, p)) {
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      if (!_rotaPlanoFoto) _rotaPlanoFoto = require('./rota-plano-foto').criar({ empresa: EMPRESA, prefixo: PREFIXO, json, lerChaveAdmin, validarSessao, ehAdmin,
        lerCacheDeProdutos: () => readJson(path.join(CACHE_DIR, '_prod_compra.json'), {}) });
      return _rotaPlanoFoto(req, res, urlObj, method, p);
    }
    // 🌻 ÍCONE E MANIFESTO — pra a aba do navegador, o favorito (Ctrl+D) e principalmente o atalho
    // na tela de início do celular. Servidos pelo servidor (não embutidos) porque o Android só
    // aceita ícone de URL real no "adicionar à tela de início". Cache de 30 dias.

    /* ─── /backfill-conferir ────────────────────────────────────── */

    if (method === 'GET' && p === (PREFIXO + '/backfill-conferir')) {
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      if (!supaCount) return semPeca(res, 'supaCount');
      const kD = lerChaveAdmin(req, urlObj);
      const sessD = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kD === process.env.ADMIN_KEY) || (sessD && ehAdmin(sessD)))) { json(res, 404, { error: 'not found' }); return true; }
      const out = { ok: true, total: null, por_mes: {}, por_canal: {} };
      // Codex: com `&ano=`, só `por_mes` era filtrado — `total` e `por_canal` somavam TUDO,
      // e o retorno ficava impossível de reconciliar depois da virada de ano. Os três usam
      // esta janela; o acumulado geral continua em `total_todos_os_anos`.
      // ⚠️ tudo declarado AQUI, antes do primeiro uso: `const` lá embaixo seria TDZ — o lint
      // passa e a rota quebra só quando alguém chama. (Havia DUAS variáveis de ano fazendo a
      // mesma coisa depois de um push meu; ficou uma só.)
      const hojeC = new Date();
      const anoC = Number(urlObj.searchParams.get('ano')) || hojeC.getFullYear();
      const ehAnoAtual = (anoC === hojeC.getFullYear());
      const mesC = ehAnoAtual ? (hojeC.getMonth() + 1) : 12;
      const _faixaAno = 'data_venda=gte.' + anoC + '-01-01&data_venda=lte.' + anoC + '-12-31';
      out.ano = anoC;
      out.total = await supaCount(EMPRESA, _faixaAno);
      out.total_todos_os_anos = await supaCount(EMPRESA, '');
      // 17/08 — mesma correção já feita na Girassol (#94/#96): a lista de meses era FIXA até
      // julho, então agosto sumia do relatório e parecia buraco no histórico quando não era.
      // Ano vira parâmetro (&ano=), com padrão no corrente; o último dia sai do calendário
      // (fevereiro fixo em 28 perderia 29/02 em ano bissexto).
      // (ano, faixa e mês atual já definidos acima — `&ano=` vale para meses, total e canais)
      for (let mm = 1; mm <= mesC; mm++) {
        const m = anoC + '-' + String(mm).padStart(2, '0');
        const ultimoDoMes = new Date(Date.UTC(anoC, mm, 0)).getUTCDate();
        const fimM = (ehAnoAtual && mm === mesC) ? String(hojeC.getDate()).padStart(2, '0') : String(ultimoDoMes).padStart(2, '0');
        out.por_mes[m] = await supaCount(EMPRESA, 'data_venda=gte.' + m + '-01&data_venda=lte.' + m + '-' + fimM);
      }
      for (const c of ['ml','shopee','tiktok','magalu','amazon','olist','madeira','leroy','outro']) {
        const n = await supaCount(EMPRESA, _faixaAno + '&canal=eq.' + c);   // Codex: canais também no ano escolhido
        if (n) out.por_canal[c] = n;
      }
      json(res, 200, out);
      return true;
    }

    // ADMIN (?k= obrigatorio — trava central intercepta rotas 'debug'): RAIO-X DO PRODUTO no Bling.
    // Mostra TODAS as chaves do produto + campos de preco/custo + o que /estoques/saldos e /produtos/fornecedores devolvem.
    // Uso: /amb-checkout-offline/debug-sku?sku=KP16&k=SUA_CHAVE

    /* ─── /backfill-limpar ──────────────────────────────────────── */

    if (method === 'GET' && p === (PREFIXO + '/backfill-limpar')) {
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      if (!supaReq) return semPeca(res, 'supaReq');
      if (!_backfill) return semPeca(res, '_backfill');
      const kD = lerChaveAdmin(req, urlObj);
      const sessD = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kD === process.env.ADMIN_KEY) || (sessD && ehAdmin(sessD)))) { json(res, 404, { error: 'not found' }); return true; }
      if (_backfill.rodando) { json(res, 200, { ok: false, msg: 'tem um backfill rodando — espere terminar (ou reinicie o serviço) antes de limpar' }); return true; }
      const del = await supaReq(EMPRESA, 'DELETE', 'vendas_historico?empresa=eq.' + EMPRESA + '', null);
      json(res, 200, { ok: del.ok, status: del.status, msg: del.ok ? '✅ tabela zerada (empresa ' + EMPRESA + '). Pode rodar o backfill do zero, mês a mês.'   /* 08/11: dizia sempre "amb" */ : '❌ falhou ao limpar: ' + ((del.body||del.erro||'')+'').slice(0,150) });
      return true;
    }

    // ADMIN (?k= ou sessão): RAIO-X DO PEDIDO CRU do Bling — mostra TODAS as chaves e qualquer campo
    // com cara de data/hora, pra decidirmos com o payload real se o Bling guarda a hora da venda.
    // Uso: /amb-checkout-offline/debug-pedido?id=116063  (o nº que aparece na coluna Pedido)
    /* ═══ PEDIDOS MOVIDOS PRA DESPACHADOS POR ENGANO ══════════════════════════════════
       Rastro do incidente de 24/08: clonar pedido no Bling COPIA a unidade de negócio, então
       o clone de uma venda Full nascia com unidade Full mesmo saindo da matriz, e o ciclo o
       mandava pra DESPACHADOS. O ciclo olha 5 dias, então há mais afetados que os poucos que
       apareceram na tela.

       ⚠️ SÓ LISTA. NÃO ALTERA NADA. Tinha um modo `gravar=1` que devolvia os pedidos pra
       ATENDIDO em lote, e foi de onde vinham TODOS os riscos apontados na revisão — inclusive
       um P1: se o conferidos.json estivesse ausente ou truncado, readJson devolve {} em
       silêncio, todo pedido pareceria "nunca bipado" e centenas de pedidos legítimos seriam
       devolvidos de uma vez. Tirei o modo inteiro, porque ele não é mais necessário: com o
       PR #195 no ar, mover um pedido pra ATENDIDO na mão AGORA GRUDA — a trava da série
       impede o ciclo de levar de volta. A parte difícil é DESCOBRIR quais são, e é isso que
       esta rota faz.

       Uso: /amb-checkout-offline/despachados-por-engano?k=ADMIN_KEY[&dias=10] */
    /* ═══ SONDA TEMPORÁRIA (25/08): clones de garantia escondidos como Full ══════════════
       Pergunta pontual do dono: "quais NFs de agosto são SÉRIE 1 mas estão na unidade
       AMB - FULL MLivre?" — clones de reposição que nasceram carimbados como Full.
       SÓ LISTA, não altera nada. Remover quando não for mais útil.

       v2 (25/08, noite): a varredura passou pra 2º PLANO. A versão síncrona morria com a
       aba do navegador — quinzena tem ~1.500 pedidos e a leitura de série custa 2-3
       chamadas com pausa anti-429 por pedido Full: 15-30 min que browser nenhum espera, e
       fechar a aba matava tudo. Agora: &acao=iniciar dispara e responde NA HORA;
       &acao=status (o padrão) mostra andamento e, no fim, o resultado. O estado vive em
       memória e morre no restart do serviço — aceitável numa sonda descartável.
       Uso: ?k=ADMIN_KEY&acao=iniciar[&de=2026-08-01&ate=2026-08-15][&un=2839148]
            ?k=ADMIN_KEY               ← consulta o andamento/resultado */

    /* ─── /backfill-teste ───────────────────────────────────────── */

    if (method === 'GET' && p === (PREFIXO + '/backfill-teste')) {
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      if (!supaReq) return semPeca(res, 'supaReq');
      if (!supaCfg) return semPeca(res, 'supaCfg');
      const kD = lerChaveAdmin(req, urlObj);
      const sessD = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kD === process.env.ADMIN_KEY) || (sessD && ehAdmin(sessD)))) { json(res, 404, { error: 'not found' }); return true; }
      const out = { ok: true };
      const { url } = supaCfg(EMPRESA);
      out.url_configurada = url ? (String(url).slice(0, 30) + '…') : 'FALTANDO';
      const marca = '__TESTE_' + Date.now();
      const ins = await supaReq(EMPRESA, 'POST', 'vendas_historico', [{ empresa: EMPRESA, numero_pedido: marca, canal: 'teste', data_venda: '2026-01-01', sku: 'TESTE-CONEXAO', quantidade: 0, valor_produto: 0 }]);
      out.gravar = { status: ins.status, ok: ins.ok, erro: ins.erro || null, resposta: (ins.body || '').slice(0, 200) };
      if (ins.ok) {
        const del = await supaReq(EMPRESA, 'DELETE', 'vendas_historico?numero_pedido=eq.' + encodeURIComponent(marca), null);
        out.apagar = { status: del.status, ok: del.ok };
        out.resultado = (del.ok) ? '✅ CONEXÃO OK — gravou e apagou o registro de teste. Pode rodar o backfill.' : '⚠️ gravou mas não apagou — confira o DELETE (mas escrita funciona)';
      } else {
        out.resultado = '❌ FALHOU ao gravar. Confira SUPABASE_URL_VENDAS_' + String(EMPRESA).toUpperCase() + ' e SUPABASE_KEY_VENDAS_' + String(EMPRESA).toUpperCase() + ' no Render (a chave TEM que ser a service_role).';
      }
      json(res, 200, out);
      return true;
    }








    // ADMIN (sessão ou ?k=): sincronizador de custos em background. ?status=1 mostra progresso.

    // ─── REAPLICAR CUSTO NO HISTÓRICO (19/08) ───────────────────────────────────
    // ?de=&ate= obrigatórios · &simular=1 mostra o que MUDARIA sem gravar (recomendado antes)
    // ?status=1 acompanha. Só admin.

    /* ─── /bling-cru ────────────────────────────────────────────── */

    if (method === 'GET' && p === (PREFIXO + '/bling-cru')) {
      if (!blingGet) return semPeca(res, 'blingGet');
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      const kB = lerChaveAdmin(req, urlObj);
      const sB = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kB === process.env.ADMIN_KEY) || (sB && ehAdmin(sB)))) { json(res, 404, { error: 'not found' }); return true; }
      const cam = String((urlObj.searchParams && urlObj.searchParams.get('caminho')) || '').trim();
      if (!/^\/[a-zA-Z0-9_\/-]+$/.test(cam)) { json(res, 400, { ok: false, erro: 'passe &caminho=/produtos/... (só GET)' }); return true; }
      const qB = String((urlObj.searchParams && urlObj.searchParams.get('q')) || '').replace(/^[?&]+/, '');
      try {
        const r = await blingGet(cam + (qB ? ('?' + qB) : ''));
        const corpo = (r && r.data) || null;
        let magro2 = corpo;
        try {   // tira as descrições gigantes, que já comeram uma resposta hoje
          magro2 = JSON.parse(JSON.stringify(corpo, (kk, vv) => (kk === 'descricaoCurta' || kk === 'descricaoComplementar' || kk === 'midia') ? undefined : vv));
        } catch (e) {}
        json(res, 200, {
          ok: !!(r && r.ok), caminho: cam, q: qB || null, status: r && r.status,
          resposta: magro2, leia: 'resposta CRUA do Bling. Se este caminho não existir, a própria API diz — melhor que eu supor.'
        });
      } catch (e) { json(res, 500, { ok: false, caminho: cam, erro: String((e && e.message) || e) }); }
      return true;
    }

    // ─── 06/08: SONDA DO PRODUTO NO BLING (só leitura) ────────────────────────
    // Nasceu do 50-AE-8F-180mm-KIT45: o fornecedor KaQi daquele SKU aponta pro
    // código de OUTRO produto (50-lisa-225mm-KIT29, custo 37,26) dentro de um kit
    // de 180mm. Hoje não estraga porque o padrão é outro fornecedor — mas se virar
    // padrão, o custo do kit passa a ser o de um produto diferente, e isso vai
    // direto pro histórico sem ninguém ver.
    // Antes de varrer o catálogo inteiro eu preciso saber se a API do Bling
    // devolve os fornecedores no detalhe do produto. Esta rota mostra o CRU.
    // Uso: /amb-checkout-offline/produto-cru?id=16433181895&k=ADMIN_KEY

    /* ─── /despachados-por-engano ───────────────────────────────── */

    if (method === 'GET' && p === (PREFIXO + '/despachados-por-engano')) {
      if (!blingGet) return semPeca(res, 'blingGet');
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      if (!dataISO) return semPeca(res, 'dataISO');
      if (!SIT_DESPACHADOS) return semPeca(res, 'SIT_DESPACHADOS');
      if (!sleep) return semPeca(res, 'sleep');
      if (!PAUSA_MS) return semPeca(res, 'PAUSA_MS');
      if (!unsFullEfetivas) return semPeca(res, 'unsFullEfetivas');
      if (!serieDaNFdoPedido) return semPeca(res, 'serieDaNFdoPedido');
      if (!detalhePedido) return semPeca(res, 'detalhePedido');
      if (!UNS_EMISSAO_PROPRIA_CASA) return semPeca(res, 'UNS_EMISSAO_PROPRIA_CASA');
      const kE = lerChaveAdmin(req, urlObj);
      const sE = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kE === process.env.ADMIN_KEY) || (sE && ehAdmin(sE)))) { json(res, 404, { error: 'not found' }); return true; }
      if (!SIT_DESPACHADOS) { json(res, 200, { ok: false, erro: 'SIT_DESPACHADOS não configurado nesta empresa' }); return true; }

      /* ⚠️ TETO DE 30 DIAS, que é a retenção do conferidos.json (purgarConferidos apaga os
         sincronizados depois disso). Além dessa janela, um pedido bipado DE VERDADE já perdeu
         o carimbo e apareceria como "movido por engano" — e como a resposta manda o admin
         mover cada listado pra ATENDIDO, um falso positivo aqui vira trabalho errado na mão.
         Melhor não listar do que listar errado. */
      /* ⚠️ 28, não 30. A purga do conferidos apaga com timestamp EXATO de 30 dias rolantes,
         mas o dataISO() corta a data pura — então pedir 30 dias faz a consulta pegar o dia da
         borda INTEIRO, e os pedidos da parte da manhã desse dia já perderam a prova de
         bipagem. Eles apareceriam como "engano" e o admin iria mexer neles à toa. Dois dias
         de folga cobrem a diferença com sobra. */
      const RETENCAO_CONF_DIAS = 28;
      const diasPedido = Number(urlObj.searchParams.get('dias')) || 10;
      const diasE = Math.min(RETENCAO_CONF_DIAS, Math.max(1, diasPedido));
      const limitouJanela = diasPedido > RETENCAO_CONF_DIAS;
      /* Codex #220 (P1): a rota tinha CÓPIA PRÓPRIA da leitura de env — com a filial nova
         (3456195) ela divergiria do ciclo: pedido legítimo série 1 do MLivre movido pelo
         ciclo apareceria aqui como "clone movido por engano". Fonte ÚNICA do ciclo.js. */
      const UN_FULL_E = unsFullEfetivas();
      const setFullE = new Set(UN_FULL_E);
      const setEmissaoPropriaE = new Set(UNS_EMISSAO_PROPRIA_CASA.concat(String(_env('UN_FULL_EMISSAO_PROPRIA') || '').split(',').map(x => x.trim()).filter(Boolean)));

      /* ⚠️ FALHA FECHADA nas duas provas de que esta rota depende. Ela não altera nada, mas
         a resposta manda o admin mover cada listado pra ATENDIDO — então listar errado vira
         trabalho errado na mão, e é tão ruim quanto alterar errado.
         1) sem AMBBKP_UN_FULL não existe classificador: nada seria Full e TODO pedido não
            bipado viraria "engano", inclusive os Full de verdade.
         2) readJson devolve {} EM SILÊNCIO se o conferidos.json estiver ausente ou truncado
            (ele é escrito de forma não atômica, então truncado é falha concreta). Aí todo
            pedido pareceria "nunca bipado". Melhor recusar do que listar em cima de prova
            que eu não consegui ler. */
      /* Não basta ter algum texto: id de unidade no Bling é NUMÉRICO. Se a env vier com
         separador errado (ponto e vírgula, espaço) ou com um token não numérico, o split
         produz um Set não vazio que NUNCA casa com nada — e aí Full de verdade que não está
         no conferidos.json seria listado como "movido por engano". */
      const unInvalidos = UN_FULL_E.filter(x => !/^\d+$/.test(x));
      if (!UN_FULL_E.length || unInvalidos.length) {
        json(res, 200, { ok: false,
          erro: !UN_FULL_E.length
            ? 'AMBBKP_UN_FULL vazia — sem ela não dá pra distinguir Full de engano, e a lista sairia toda errada'
            : 'AMBBKP_UN_FULL tem valor que não é id numérico: ' + unInvalidos.join(', ') + ' — separe por vírgula, só números. Como está, nenhum pedido casaria e os Full apareceriam como engano' });
        return true;
      }
      let confE;
      try {
        const cruE = fs.readFileSync(CONFERIDOS_FILE, 'utf8');
        confE = JSON.parse(cruE);
        /* Array TAMBÉM é 'object'. E um array aqui é formato alcançável de verdade — a rota de
           restauração aceita array em body.conferidos com a mesma checagem frouxa. Se passasse,
           toda busca por id daria undefined e TODO pedido viraria "nunca bipado". */
        if (!confE || typeof confE !== 'object' || Array.isArray(confE)) throw new Error('esperava um mapa de pedidos, veio ' + (Array.isArray(confE) ? 'uma lista' : typeof confE));
      } catch (eC) {
        if (eC && eC.code === 'ENOENT') {
          json(res, 200, { ok: false, erro: 'conferidos.json não existe — sem a prova de bipagem todo pedido pareceria não bipado; não vou listar' });
          return true;
        }
        json(res, 200, { ok: false, erro: 'não consegui ler o conferidos.json (' + String(eC.message || eC).slice(0, 80) + ') — sem a prova de bipagem a lista sairia errada' });
        return true;
      }

      /* Toda chamada com prazo. Sem isto, se o Bling aceitar a conexão e parar de responder,
         o await fica pendurado pra sempre e a rota nunca devolve nada — o repo já documenta
         exatamente esse comportamento no listarAtendidos e usa AbortController lá. */
      const comPrazo = async (fn, ms) => {
        const teto = ms || 45000;
        const ac = new AbortController();
        const tm = setTimeout(() => ac.abort(), teto);
        /* DUAS camadas, de propósito. O AbortController CANCELA o fetch da API — é o certo,
           e é o padrão que o listarAtendidos já usa. Mas o blingGet chama garantirToken()
           ANTES, e o gerenciador de token faz fetch próprio, que não recebe este signal: se
           o travamento for lá, abortar não adianta porque a chamada da API nem começou.
           A corrida garante que a rota SEMPRE responde. Ela não cancela o fetch do token
           (a conexão fica pendurada até o SO derrubar), e por isso não substitui o abort —
           some com ele e voltam as conexões penduradas que o PR #183 consertou. Para uma
           rota de diagnóstico chamada de vez em quando, conexão vazando é bem menos ruim que
           requisição que nunca volta. O certo mesmo é passar o prazo pro tokenManager, mas
           ele é compartilhado pelas 3 empresas e por todos os fluxos — fica pra um PR
           próprio, não pra dentro deste. */
        let estouro;
        const relogio = new Promise((_, rej) => { estouro = setTimeout(() => rej(new Error('o Bling não respondeu em ' + Math.round(teto / 1000) + 's (pode ser a etapa do token, que não aceita cancelamento)')), teto + 5000); });
        try { return await Promise.race([fn(ac.signal), relogio]); }
        finally { clearTimeout(tm); clearTimeout(estouro); }
      };

      const hojeE = new Date(); const iniE = new Date(hojeE); iniE.setDate(iniE.getDate() - diasE);
      const suspeitos = [], full = [], bipados = [], naoResolvidos = [];
      let vistos = 0, indeterminados = 0, truncou = false;
      const TETO_PAG = 40;
      try {
        for (let pag = 1; pag <= TETO_PAG; pag++) {
          /* ⚠️ PARÂMETROS CERTOS. O repo já documenta isto em ambtotal/blingApi.js desde 28/07:
             /pedidos/vendas quer dataInicial/dataFinal — com dataEmissaoInicial/Final o Bling
             IGNORA o filtro e devolve TODOS os pedidos daquela situação, de todos os tempos.
             Aqui isso seria grave: o `dias` viraria decoração, a varredura pegaria o histórico
             inteiro, e pedido antigo cuja prova de bipagem já foi purgada apareceria como
             "movido por engano" — mandando o admin mexer em pedido que estava certo.
             (o endpoint /nfe usa dataEmissaoInicial de verdade; o de pedidos, não) */
          const qsE = `idsSituacoes=${SIT_DESPACHADOS}&dataInicial=${dataISO(iniE)}&dataFinal=${dataISO(hojeE)}`;
          const rE = await comPrazo(sig => blingGet(`/pedidos/vendas?${qsE}&pagina=${pag}&limite=100`, 3, sig));
          if (!rE || rE.ok === false) {
            json(res, 200, { ok: false, erro: 'o Bling falhou ao listar (página ' + pag + ') — varredura INCOMPLETA, não use este resultado', parcial: { vistos, encontrados_ate_aqui: suspeitos.length } });
            return true;
          }
          const arrE = (rE.data && rE.data.data) || [];
          if (!arrE.length) break;
          for (const ped of arrE) {
            /* confere a situação AQUI também: o mesmo blingApi.js filtra localmente
               (`bruto.filter(p => p.situacao?.id === statusId)`) porque a API às vezes devolve
               pedido de outra situação. Sem isto, um pedido que nem está em DESPACHADOS
               entraria na lista de "movidos por engano". */
            /* Exige casamento EXATO. Se a listagem vier sem `situacao`, não dá pra afirmar que
               o pedido está em DESPACHADOS — e o blingApi.js já documenta que o Bling às vezes
               ignora o filtro de situação. Deixar passar "porque não veio o campo" colocaria
               pedido de outro status na lista de reversão manual. */
            if (!ped.situacao || String(ped.situacao.id) !== String(SIT_DESPACHADOS)) continue;
            vistos++;
            const idE = String(ped.id);
            let unE = (ped.loja && ped.loja.unidadeNegocio && ped.loja.unidadeNegocio.id) || null;
            let viaDetalhe = false;
            if (unE == null && ped.loja) {
              let det = null;
              try { det = await comPrazo(sig => detalhePedido(idE, sig)); } catch (e) { det = null; }
              await sleep(PAUSA_MS);
              if (!det) { indeterminados++; naoResolvidos.push({ id: idE, numero: ped.numero, motivo: 'o detalhe do pedido não veio do Bling' }); continue; }
              unE = (det.loja && det.loja.unidadeNegocio && det.loja.unidadeNegocio.id) || null;
              viaDetalhe = true;
            }
            const ehPelaUnidade = unE != null && setFullE.has(String(unE));
            const cE = confE[idE];
            const bipadoE = !!(cE && cE.conferido_em);
            const linha = { id: idE, numero: ped.numero, data: ped.data || null,
                            loja: (ped.loja && (ped.loja.nome || ped.loja.id)) || null,
                            un_da_loja: unE, via_detalhe: viaDetalhe || undefined };

            /* A unidade sozinha não basta: o clone de uma venda Full tem unidade Full. Série 1
               = emissão nossa, da matriz. Mesma regra do ciclo (PR #195). Sem isto a rota não
               acharia justamente os pedidos que existe pra achar. */
            let serieE = null;
            if (ehPelaUnidade) {
              try { const nfE = await comPrazo(sig => serieDaNFdoPedido(idE, sig)); serieE = nfE && nfE.serie ? String(nfE.serie) : null; }
              catch (e) { serieE = null; }
              await sleep(PAUSA_MS);
              if (serieE) linha.serie_nf = serieE;
              else { indeterminados++; naoResolvidos.push({ id: idE, numero: ped.numero, motivo: 'unidade é Full mas não consegui descobrir a série da NF' }); continue; }
            }
            /* Codex #220 (P1): série 1 SÓ é clone fora das unidades de emissão própria — no
               MLivre (2839148 e a nova 3456195) série 1 pela matriz é o fluxo NORMAL (#202). */
            const emissaoPropriaE = ehPelaUnidade && setEmissaoPropriaE.has(String(unE || ''));
            if (ehPelaUnidade && (serieE !== '1' || emissaoPropriaE)) { full.push(linha); continue; }   // Full de verdade
            if (bipadoE) { bipados.push(linha); continue; }                        // passou pelo checkout
            if (ehPelaUnidade) linha.motivo = 'unidade Full mas NF série 1 — clone da matriz';
            suspeitos.push(linha);
          }
          /* Página cheia no teto = ainda há pedidos que eu não olhei. Dizer ok:true aqui seria
             afirmar que a varredura foi completa sem ter sido. */
          if (pag === TETO_PAG && arrE.length === 100) truncou = true;
          if (arrE.length < 100) break;
          await sleep(PAUSA_MS);
        }
      } catch (e) {
        json(res, 200, { ok: false, erro: String(e.message || e).slice(0, 200), parcial: { vistos, suspeitos: suspeitos.length } });
        return true;
      }

      json(res, 200, {
        ok: true,
        modo: 'SÓ LISTA — esta rota não altera nenhum pedido',
        como_corrigir: 'mova cada um pra ATENDIDO no Bling; com a trava da série (PR #195) no ar, ele não volta mais pra DESPACHADOS',
        varredura_completa: !truncou,
        aviso: truncou ? `parei em ${TETO_PAG} páginas e a última veio cheia — há pedidos NÃO examinados; rode com dias menor` : undefined,
        janela_dias: diasE,
        janela_limitada: limitouJanela ? `você pediu ${diasPedido} dias, mas ${RETENCAO_CONF_DIAS} é o limite: além disso a prova de bipagem já foi apagada e pedido bipado apareceria como engano` : undefined,
        situacao_lida: SIT_DESPACHADOS, un_full_configurado: UN_FULL_E,
        resumo: { vistos, movidos_por_engano: suspeitos.length, full_corretos: full.length,
                  bipados_corretos: bipados.length, nao_resolvidos: indeterminados },
        movidos_por_engano: suspeitos,
        nao_resolvidos: naoResolvidos,
        full_corretos: full.slice(0, 30),
        bipados_corretos: bipados.slice(0, 30)
      });
      return true;
    }

    /* ─── /magalu-caca ──────────────────────────────────────────── */

    /* 25/12/2026 — O VIGIA DAS VENDAS (lib/checkout/vigia-vendas): GET = o que ele achou de madrugada (o aviso do dashboard); ?conferir=ver|gravar[&de=&ate=]
       confere agora (gravar tira a cópia que é certeza); POST { ciente } = "já conferi" este caso. Só admin. */
    if (p === (PREFIXO + '/vigia-vendas') && (method === 'GET' || method === 'POST')) {
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      if (!supaReq) return semPeca(res, 'supaReq');
      const kV = lerChaveAdmin(req, urlObj), sV = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kV === process.env.ADMIN_KEY) || (sV && ehAdmin(sV)))) { json(res, 404, { error: 'not found' }); return true; }
      const vig = require('./vigia-vendas').daEmpresa({ empresa: EMPRESA, supaReq, CACHE_DIR, limparCache: () => { for (const k of Object.keys(_histCache || {})) delete _histCache[k]; } });
      if (method === 'POST') {
        let b = {}; try { const _rb = await readBody(req); b = (_rb && typeof _rb === 'object') ? _rb : JSON.parse(_rb || '{}'); } catch (e) { b = {}; }
        const deu = vig.ciente(String(b.ciente || '')); json(res, deu ? 200 : 404, deu ? vig.estado() : { ok: false, erro: 'esse caso não está na lista' }); return true;
      }
      const cV = urlObj.searchParams.get('conferir'), deV = urlObj.searchParams.get('de'), ateV = urlObj.searchParams.get('ate');
      if (cV == null) { json(res, 200, vig.estado()); return true; }
      if (cV !== 'ver' && cV !== 'gravar') { json(res, 400, { ok: false, erro: 'conferir=ver (só mostra) ou conferir=gravar' }); return true; }
      if (!deV !== !ateV) { json(res, 400, { ok: false, erro: 'passe de e ate, ou nenhum dos dois' }); return true; }
      try { json(res, 200, await vig.rodar({ de: deV || undefined, ate: ateV || undefined, consertar: cV === 'gravar' })); } catch (e) { json(res, 400, { ok: false, erro: String((e && e.message) || e).slice(0, 160) }); }
      return true;
    }

    if (method === 'GET' && p === (PREFIXO + '/magalu-caca')) {
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      if (!supaReq) return semPeca(res, 'supaReq');
      if (!_mgc) return semPeca(res, '_mgc');
      if (!_histCache) return semPeca(res, '_histCache');
      if (!cacaMagalu) return semPeca(res, 'cacaMagalu');
      const kM = lerChaveAdmin(req, urlObj);
      const sM = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kM === process.env.ADMIN_KEY) || (sM && ehAdmin(sM)))) { json(res, 404, { error: 'not found' }); return true; }
      if (urlObj.searchParams.get('status')) { json(res, 200, { ok: true, status: _mgc }); return true; }
      // ?limpar=1 — apaga do histórico SÓ as linhas gravadas por esta caça (numero_pedido
      // começa com 'MG-'). Serve pra desfazer uma gravação errada sem tocar no que veio do
      // Bling. Depois é só rodar a caça de novo.
      if (urlObj.searchParams.get('limpar')) {
        const deL2 = String(urlObj.searchParams.get('de') || '').slice(0, 10);
        const ateL2 = String(urlObj.searchParams.get('ate') || '').slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(deL2) || !/^\d{4}-\d{2}-\d{2}$/.test(ateL2)) { json(res, 400, { ok: false, erro: 'passe &de=&ate=' }); return true; }
        const del2 = await supaReq(EMPRESA, 'DELETE', 'vendas_historico?empresa=eq.' + EMPRESA + '&canal=eq.magalu&numero_pedido=like.MG-*&data_venda=gte.' + deL2 + '&data_venda=lte.' + ateL2, null);
        try { for (const k9 of Object.keys(_histCache)) delete _histCache[k9]; } catch (e) {}
        json(res, del2.ok ? 200 : 500, { ok: del2.ok, msg: del2.ok ? ('🧹 linhas da caça da Magalu apagadas em ' + deL2 + ' a ' + ateL2 + ' — o que veio do Bling continua intacto. Agora rode a caça de novo.') : ('falhou: status ' + del2.status), status_http: del2.status });
        return true;
      }
      const deM = String(urlObj.searchParams.get('de') || '').slice(0, 10);
      const ateM = String(urlObj.searchParams.get('ate') || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(deM) || !/^\d{4}-\d{2}-\d{2}$/.test(ateM)) { json(res, 400, { ok: false, erro: 'passe &de=AAAA-MM-DD&ate=AAAA-MM-DD' }); return true; }
      if (_mgc.rodando) { json(res, 200, { ok: true, ja_rodando: true, status: _mgc }); return true; }
      /* 25/12/2026 — ?acertar=ver mostra o que muda (nada é gravado); ?acertar=gravar põe no histórico a comissão e o frete que o Magalu cobrou e tira
         o pedido contado duas vezes (lib/checkout/magalu-historico-acerto) */
      const acM = urlObj.searchParams.get('acertar');
      if (acM != null) {
        if (acM !== 'ver' && acM !== 'gravar') { json(res, 400, { ok: false, erro: 'acertar=ver (só mostra) ou acertar=gravar' }); return true; }
        if (deM > ateM) { json(res, 400, { ok: false, erro: 'de é depois de ate' }); return true; }
        const rodA = cacaMagalu(deM, ateM, EMPRESA, { acertar: acM });
        if (acM === 'gravar') { rodA.catch((e) => console.log('[CACA-MAGALU] ' + (e.message || e))); json(res, 200, { ok: true, msg: 'acerto do Magalu iniciado (' + deM + ' a ' + ateM + ') — acompanhe em ' + PREFIXO + '/magalu-caca?status=1' }); return true; }
        const rA = await rodA, aA = (rA && rA.acerto) || null;
        json(res, 200, rA && rA.adiado ? { ok: false, erro: rA.adiado } : aA && !aA.erro ? { ok: true, acerto: aA } : { ok: false, erro: (aA && aA.erro) || 'sem resposta' });
        return true;
      }
      cacaMagalu(deM, ateM, EMPRESA, { refazer: urlObj.searchParams.get('refazer') === '1' }).catch(e => console.log('[CACA-MAGALU] ' + (e.message || e)));
      json(res, 200, { ok: true, msg: '🛒 caça da Magalu iniciada em background (' + deM + ' a ' + ateM + ') — acompanhe em ' + PREFIXO + '/magalu-caca?status=1 (acrescente &k= com a sua chave)', de: deM, ate: ateM });
      return true;
    }

    // 🧮 PLANO DE COMPRA — o motor. Junta ritmo de venda (histórico), saldo e imagem (Bling) e custo
    // (_custos.json) e devolve, por SKU: quanto comprar pra cobrir lead time + cobertura desejada,
    // o quanto isso custa e QUANTO LUCRO ESTÁ EM RISCO se faltar. Ordenado pelo risco, não pelo volume.
    // Uso: /amb-checkout-offline/plano-compra?lead=4&cob=5&seg=0.5&base=180&curva=A

    /* ─── /magalu-debug ─────────────────────────────────────────── */

    if (method === 'GET' && p === (PREFIXO + '/magalu-debug')) {
      if (!blingGet) return semPeca(res, 'blingGet');
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      const kG = lerChaveAdmin(req, urlObj);
      const sG = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kG === process.env.ADMIN_KEY) || (sG && ehAdmin(sG)))) { json(res, 404, { error: 'not found' }); return true; }
      const diaG = String(urlObj.searchParams.get('dia') || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(diaG)) { json(res, 400, { ok: false, erro: 'use ?dia=AAAA-MM-DD&k=ADMIN_KEY' }); return true; }
      const outG = { dia: diaG, magalu: [], bling: { paginas: 0, pedidos: 0, datas: {}, amostra: [] }, casamento: null, erros: [] };
      /* Codex #575: o casamento usa TODOS os pedidos buscados, não só a amostra de 10 (que é só pra
         exibir). Com mais de 10 no dia, o pedido da Magalu cujo par vinha depois saía "não casa". */
      const chavesB = new Set();
      try {
        // o módulo magalu-oauth roda NO MESMO serviço — a chamada é local (foi o HTTP 404 da 1ª tentativa)
        // mesmos parâmetros que a CAÇA usa (empresa da env AMBBKP_MAGALU_EMPRESA e 40 páginas):
        // com 6 páginas o dia 31/07 voltou VAZIO — a listagem da Magalu vem do mais recente pro
        // mais antigo, então as primeiras 300 eram de agosto e o filtro do dia zerava tudo.
        const urlMg = 'http://127.0.0.1:' + (process.env.PORT || 3000) + '/magalu/pedidos-do-dia?empresa=' + encodeURIComponent(_env('MAGALU_EMPRESA') || EMPRESA) + '&desde=' + diaG + '&ate=' + diaG + '&paginas=40&k=' + encodeURIComponent(process.env.ADMIN_KEY || '');
        const rMg = await fetch(urlMg, { timeout: 120000 });
        const jMg = rMg.ok ? await rMg.json().catch(() => null) : null;
        if (!jMg) outG.erros.push('magalu: HTTP ' + rMg.status);
        else {
          outG.magalu_total = (jMg.pedidos || []).length;
          outG.magalu = (jMg.pedidos || []).slice(0, 8).map(x => ({ code: x.code, id: x.id || null, purchased_at: x.purchased_at, status: x.status, total: x.total, itens: (x.itens || []).length, skus: (x.itens || []).map(i9 => i9.sku).slice(0, 3) }));
        }
      } catch (e) { outG.erros.push('magalu: ' + String(e.message || e).slice(0, 140)); }
      try {
        for (let pg = 1; pg <= 12; pg++) {
          const rB = await blingGet('/pedidos/vendas?dataInicial=' + diaG + '&dataFinal=' + diaG + '&pagina=' + pg + '&limite=100');
          const lote = (rB && rB.ok && rB.data && rB.data.data) || [];
          outG.bling.paginas = pg;
          outG.bling.pedidos += lote.length;
          for (const pd of lote) {
            const dtB = String(pd.data || pd.dataSaida || '').slice(0, 10) || '?';
            outG.bling.datas[dtB] = (outG.bling.datas[dtB] || 0) + 1;
            const lojaB = String((pd.loja && pd.loja.id) || '?');
            outG.bling.lojas = outG.bling.lojas || {};
            outG.bling.lojas[lojaB] = (outG.bling.lojas[lojaB] || 0) + 1;   // TODAS as lojas do dia (a amostra é só 10)
            if (pd.numeroLoja) chavesB.add(String(pd.numeroLoja).trim());
            if (pd.numeroPedidoLoja) chavesB.add(String(pd.numeroPedidoLoja).trim());
            if (outG.bling.amostra.length < 10) outG.bling.amostra.push({ id: pd.id, numero: pd.numero, data: dtB, numeroLoja: pd.numeroLoja || null, numeroPedidoLoja: pd.numeroPedidoLoja || null, loja: lojaB });
          }
          if (lote.length < 100) break;
          await new Promise(r0 => setTimeout(r0, 300));
        }
      } catch (e) { outG.erros.push('bling: ' + String(e.message || e).slice(0, 140)); }
      try {
        outG.casamento = outG.magalu.map(m => ({ code: m.code, id: m.id, casa_por_code: chavesB.has(String(m.code)), casa_por_id: chavesB.has(String(m.id || '')) }));
        const lojasB = {};
        for (const a of outG.bling.amostra) { const l = String(a.loja || '?'); lojasB[l] = (lojasB[l] || 0) + 1; }
        outG.bling.lojas_na_amostra = lojasB;   // se nenhuma loja for a da Magalu, o pedido não existe no Bling
      } catch (e) {}
      json(res, 200, outG);
      return true;
    }

    // FLEX-DEBUG (13/08) — o billing NAO tem o bonus de envio: a rodada de 01/08 a 13/08 achou
    // 504 creditos e ZERO bonus (so "Cancelamento de..."). Antes de escolher a fonte definitiva,
    // esta rota mostra, PARA UMA VENDA, o que cada fonte candidata responde de verdade:
    //   1) /shipments/{id}            → logistic_type, base_cost, list_cost/cost
    //   2) /shipments/{id}/costs      → senders[0].cost, compensation, compensations[]
    //   3) /orders/{id}               → payments[] (shipping_cost) e o que houver de credito
    //   4) o que existe no _ml_billing.json daquela venda (por order e por pack)
    // So leitura, nada e gravado.

    /* ─── /sku-repara ───────────────────────────────────────────── */

    if (method === 'GET' && p === (PREFIXO + '/sku-repara')) {
      if (!blingGet) return semPeca(res, 'blingGet');
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      if (!supaReq) return semPeca(res, 'supaReq');
      if (!_backfill) return semPeca(res, '_backfill');
      if (!_mgc) return semPeca(res, '_mgc');
      if (!_histCache) return semPeca(res, '_histCache');
      /* Codex #575: a trava é um `let` booleano da empresa — ocioso é `false`, então testar o VALOR
         tratava "ocioso" como peça ausente, e passar `true` caía no 409. Além disso um boolean
         destructurado é cópia: gravar nele não chega na empresa. Por isso a peça é um ACESSOR
         `{ get(), set(v) }`, e a ausência é testada separadamente do estado. */
      if (!_reparoAtivo || typeof _reparoAtivo.get !== 'function' || typeof _reparoAtivo.set !== 'function') return semPeca(res, '_reparoAtivo');
      const kR = lerChaveAdmin(req, urlObj);
      const sR = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kR === process.env.ADMIN_KEY) || (sR && ehAdmin(sR)))) { json(res, 404, { error: 'not found' }); return true; }
      const deSku = String(urlObj.searchParams.get('de') || '').trim();
      const paraSku = String(urlObj.searchParams.get('para') || '').trim();
      const aplicar = urlObj.searchParams.get('aplicar') === '1';
      if (!deSku || !paraSku) { json(res, 400, { ok: false, erro: 'use ?de=SKU_ANTIGO&para=SKU_NOVO&k=ADMIN_KEY (sem &aplicar=1 simula)' }); return true; }
      if (deSku === paraSku) { json(res, 400, { ok: false, erro: 'de e para são iguais' }); return true; }
      const outR = { ok: true, de: deSku, para: paraSku, simulacao: !aplicar, linhas: 0, atualizadas: 0, avisos: [] };
      // o backfill/caça apagam e regravam o período — não mexer no histórico enquanto isso
      if (_backfill && _backfill.rodando) { json(res, 409, { ok: false, erro: 'backfill rodando — tente depois' }); return true; }
      /* Checar `_backfill.rodando` UMA vez não basta: a varredura do catálogo logo abaixo demora,
         e um backfill iniciado no meio apaga e regrava o período com o SKU ANTIGO, desfazendo o
         reparo em silêncio. O reparo levanta a própria trava e os dois lados a respeitam. */
      if (_reparoAtivo.get()) { json(res, 409, { ok: false, erro: 'outro reparo de SKU em andamento — tente depois' }); return true; }
      _reparoAtivo.set(true);
      try {
      if (_mgc && _mgc.rodando) { json(res, 409, { ok: false, erro: 'caça da Magalu rodando — tente depois' }); return true; }
      // 1) o SKU de destino TEM que existir no catálogo (senão o de-para cria outro órfão).
      //    Varredura completa: o filtro ?codigo= do Bling não é confiável.
      let achouDestino = false, aindaExisteOrigem = false, completo = false;
      try {
        for (let pg = 1; pg <= 200; pg++) {
          const rc = await blingGet('/produtos?pagina=' + pg + '&limite=100&criterio=2');
          if (!rc || !rc.ok) { json(res, 200, { ok: false, erro: 'catálogo: página ' + pg + ' falhou — de-para abortado' }); return true; }
          const lote = (rc.data && rc.data.data) || [];
          for (const pr of lote) {
            const cd = String(pr.codigo || '').trim();
            if (cd === paraSku) achouDestino = true;
            if (cd === deSku) aindaExisteOrigem = true;
          }
          if (lote.length < 100) { completo = true; break; }
          await new Promise(r0 => setTimeout(r0, 250));
        }
      } catch (e) { json(res, 200, { ok: false, erro: 'catálogo: ' + String(e.message || e).slice(0, 140) }); return true; }
      if (!completo) { json(res, 200, { ok: false, erro: 'catálogo maior que o teto — de-para abortado' }); return true; }
      if (!achouDestino) { json(res, 200, { ok: false, erro: 'o SKU de destino (' + paraSku + ') NÃO existe no catálogo do Bling — de-para abortado' }); return true; }
      if (aindaExisteOrigem) outR.avisos.push('atenção: ' + deSku + ' AINDA existe no catálogo — confirme que o rename é esse mesmo antes de aplicar');
      // 2) quantas linhas do histórico têm exatamente esse SKU (paginação por chave)
      let ultId = 0;
      try {
        for (let volta = 0; volta < 300; volta++) {
          const q = 'vendas_historico?empresa=eq.' + EMPRESA + '&sku=eq.' + encodeURIComponent(deSku) + '&id=gt.' + ultId + '&select=id&order=id.asc&limit=1000';
          const rr = await supaReq(EMPRESA, 'GET', q, null);
          if (!rr.ok) { json(res, 200, { ok: false, erro: 'histórico: HTTP ' + rr.status }); return true; }
          let arr = null; try { arr = JSON.parse(rr.body || 'null'); } catch (e) { arr = null; }
          if (!Array.isArray(arr)) { json(res, 200, { ok: false, erro: 'histórico: resposta ilegível' }); return true; }
          outR.linhas += arr.length;
          for (const l of arr) { const idL = Number(l && l.id) || 0; if (idL > ultId) ultId = idL; }
          if (arr.length < 1000) break;
        }
      } catch (e) { json(res, 200, { ok: false, erro: 'histórico: ' + String(e.message || e).slice(0, 140) }); return true; }
      if (!outR.linhas) { outR.avisos.push('nenhuma linha com esse SKU exato no histórico'); json(res, 200, outR); return true; }
      if (!aplicar) { outR.msg = outR.linhas + ' linha(s) mudariam de ' + deSku + ' para ' + paraSku + '. Repita com &aplicar=1 pra gravar.'; json(res, 200, outR); return true; }
      // 3) aplica — um PATCH só, com filtro EXATO (nada de like/prefixo)
      const rp = await supaReq(EMPRESA, 'PATCH', 'vendas_historico?empresa=eq.' + EMPRESA + '&sku=eq.' + encodeURIComponent(deSku), { sku: paraSku, sku_anterior: deSku });
      /* Codex (#185/#186): o PATCH mudou o histórico, mas o _histCache guarda os agregados por até
         30 min — sem limpar, o dashboard segue mostrando o SKU ANTIGO e o reparo parece ter
         falhado. Mesma limpeza que o backfill e a caça já fazem.
         E limpa depois do PATCH que DEU CERTO, não antes do segundo: quando o primeiro falha e
         entra o de reserva, uma consulta do dashboard no meio repovoava o cache com o dado velho,
         e nada mais limpava — os agregados ficavam errados até o TTL vencer. */
      const _limpaHist = () => { try { for (const _k of Object.keys(_histCache)) delete _histCache[_k]; } catch (e) {} };
      if (!rp.ok) {
        // sku_anterior pode não existir como coluna — tenta de novo só com o sku
        const rp2 = await supaReq(EMPRESA, 'PATCH', 'vendas_historico?empresa=eq.' + EMPRESA + '&sku=eq.' + encodeURIComponent(deSku), { sku: paraSku });
        if (!rp2.ok) { _limpaHist(); json(res, 200, { ok: false, erro: 'PATCH falhou: HTTP ' + rp.status + ' / ' + rp2.status, detalhe: String(rp.body || '').slice(0, 200) }); return true; }
        _limpaHist();
        outR.avisos.push('coluna sku_anterior não existe — gravado só o sku novo');
      } else _limpaHist();
      // 4) confere: não pode sobrar linha com o SKU antigo
      let sobrou = 0;
      try {
        const rc2 = await supaReq(EMPRESA, 'GET', 'vendas_historico?empresa=eq.' + EMPRESA + '&sku=eq.' + encodeURIComponent(deSku) + '&select=id&limit=5', null);
        if (rc2.ok) { const a2 = JSON.parse(rc2.body || '[]'); sobrou = Array.isArray(a2) ? a2.length : 0; }
      } catch (e) {}
      outR.atualizadas = outR.linhas - sobrou;
      outR.sobraram_com_sku_antigo = sobrou;
      if (sobrou) outR.avisos.push('ainda sobraram linhas com o SKU antigo — rode de novo');
      json(res, 200, outR);
      return true;
      } finally { _reparoAtivo.set(false); }


    }

    // SKU ÓRFÃO (13/08) — MEDIÇÃO pro caso do rename de SKU no Bling (achado no app de
    // Devoluções: a venda antiga guarda o SKU velho e, depois do rename, ninguém acha o produto;
    // o histórico do dashboard parte em dois no dia do rename). Antes de trocar a chave de
    // agregação por produto_id, esta rota MEDE o tamanho do problema: quantos SKUs do histórico
    // não existem mais no catálogo, e quanto faturamento está preso neles.
    // Uso: GET /amb-checkout-offline/sku-orfaos?de=AAAA-MM-DD&ate=AAAA-MM-DD&k=ADMIN_KEY
    // Só leitura. O catálogo é varrido INTEIRO (o filtro ?codigo= do Bling não é confiável —
    // ora volta vazio pra produto que existe, ora ignora o filtro), montando codigo → id.
    /* ═══ 21/08 — DE-PARA AUTOMÁTICO DE SKU RENOMEADO ═══════════════════════════════════════
    Nasceu do FL-1011-PRETO: renomeado no Bling para 3933398010054, o código antigo deixou de
    existir e as 53 vendas antigas ficaram sem custo. O Diego resolveu à mão pela planilha, mas
    isso vai acontecer de novo a cada rename.
    COMO DESCOBRE: o Bling troca o CÓDIGO e mantém o `id` do produto. O cache de custos guarda
    `{ id, custo }` por SKU — inclusive dos que já foram renomeados. Então: id do SKU velho no
    cache × código que esse mesmo id tem HOJE no catálogo = o par antigo→novo. Funciona
    retroativamente, não só pra renames futuros.
    NÃO altera nada sozinho: devolve os pares e o Diego decide (o `sku-repara`, que já existe,
    é quem troca no histórico). */

    /* ─── /tiktok-completar-tarifa ──────────────────────────────── */

    if (method === 'GET' && p === (PREFIXO + '/tiktok-completar-tarifa')) {
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      if (!completarTarifaTikTok) return semPeca(res, 'completarTarifaTikTok');
      const kT = lerChaveAdmin(req, urlObj);
      const sT = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kT === process.env.ADMIN_KEY) || (sT && ehAdmin(sT)))) { json(res, 404, { error: 'not found' }); return true; }
      const r = await completarTarifaTikTok(urlObj.searchParams.get('dias'), { simular: urlObj.searchParams.get('simular') === '1' });
      json(res, 200, r);
      return true;
    }

    // ── CANÁRIO MARKETPLACE × BLING na AMB (17/08) ────────────────────────────────
    // Portado da Girassol, onde pegou 38 pedidos da Shopee que não desceram ao Bling depois do
    // token da integração expirar em silêncio. Vem pra cá porque agosto da AMB fechou com 723
    // linhas (~43/dia contra ~54/dia em julho): sem conferir, não dá pra saber se é venda menor
    // ou pedido que não chegou. A lib é a mesma; só as fontes mudam de empresa.
    /* 06/09 — RAIO-X DE UMA VENDA. O canário insistia em acusar a 2000018258015754 mesmo com
       ela no Bling (entregue, NF emitida), e passamos cinco rodadas de conserto no escuro
       porque eu só via o resultado da comparação, nunca os dois lados. Esta rota mostra o que
       o ML responde e o que o Bling tem, lado a lado — pra o próximo caso ser resolvido em
       minutos em vez de rodadas. */

    /* ─── /varrer-fornecedores ──────────────────────────────────── */

    if (method === 'GET' && (p === (PREFIXO + '/varrer-fornecedores') || p === (PREFIXO + '/varrer-fornecedores-status'))) {
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      if (!estadoVarrerForn) return semPeca(res, 'estadoVarrerForn');
      if (!varrerFornecedores) return semPeca(res, 'varrerFornecedores');
      const kV = lerChaveAdmin(req, urlObj);
      const sV = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kV === process.env.ADMIN_KEY) || (sV && ehAdmin(sV)))) { json(res, 404, { error: 'not found' }); return true; }
      const _estV = estadoVarrerForn();
      if (p.endsWith('-status')) { json(res, 200, { ok: true, status: _estV }); return true; }
      if (_estV.rodando) { json(res, 200, { ok: false, msg: 'já está varrendo — acompanhe em /varrer-fornecedores-status', status: _estV }); return true; }
      const maxV = (urlObj.searchParams && urlObj.searchParams.get('max')) || '1000';
      varrerFornecedores(maxV).catch(e => { estadoVarrerForn().rodando = false; console.log('[FORNECEDORES] ' + e.message); });
      json(res, 202, { ok: true, msg: 'varredura iniciada em segundo plano (só leitura, não altera nada no Bling)', max: Number(maxV), status: (PREFIXO + '/varrer-fornecedores-status') });
      return true;
    }

    // testa se o Bling devolve a ETIQUETA em PDF (vs ZPL) p/ um pedido
    // uso: /amb-checkout-offline/debug-etiqueta-fmt/{idDoPedido}

    /* ─── /varrer-fornecedores-status ───────────────────────────── */

    if (method === 'GET' && (p === (PREFIXO + '/varrer-fornecedores') || p === (PREFIXO + '/varrer-fornecedores-status'))) {
      if (!ehAdmin) return semPeca(res, 'ehAdmin');
      if (!estadoVarrerForn) return semPeca(res, 'estadoVarrerForn');
      if (!varrerFornecedores) return semPeca(res, 'varrerFornecedores');
      const kV = lerChaveAdmin(req, urlObj);
      const sV = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kV === process.env.ADMIN_KEY) || (sV && ehAdmin(sV)))) { json(res, 404, { error: 'not found' }); return true; }
      const _estV = estadoVarrerForn();
      if (p.endsWith('-status')) { json(res, 200, { ok: true, status: _estV }); return true; }
      if (_estV.rodando) { json(res, 200, { ok: false, msg: 'já está varrendo — acompanhe em /varrer-fornecedores-status', status: _estV }); return true; }
      const maxV = (urlObj.searchParams && urlObj.searchParams.get('max')) || '1000';
      varrerFornecedores(maxV).catch(e => { estadoVarrerForn().rodando = false; console.log('[FORNECEDORES] ' + e.message); });
      json(res, 202, { ok: true, msg: 'varredura iniciada em segundo plano (só leitura, não altera nada no Bling)', max: Number(maxV), status: (PREFIXO + '/varrer-fornecedores-status') });
      return true;
    }

    // testa se o Bling devolve a ETIQUETA em PDF (vs ZPL) p/ um pedido
    // uso: /amb-checkout-offline/debug-etiqueta-fmt/{idDoPedido}
    return false;
  };
}

module.exports = { criarRotasPainel, ROTAS_DAS_PECAS };
