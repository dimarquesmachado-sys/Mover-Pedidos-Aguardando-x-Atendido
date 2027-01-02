// ════════════════════════════════════════════════════════════════════════════════
//  DETECTOR DE IDENTIFICADOR ÓRFÃO (24/08/2026)
// ════════════════════════════════════════════════════════════════════════════════
//  Nasceu do PR #189: ao extrair 3 funções para lib/vendas-ops.js, QUATRO estados
//  ficaram órfãos (_reapC, supaCfg, _varFor, _histCache) — o código usava nomes que
//  só existiam no arquivo de origem. Dois derrubavam a rota na hora; o do _histCache
//  estava dentro de um catch vazio, então falhava EM SILÊNCIO: nada quebrava, a
//  invalidação do cache só deixava de acontecer.
//
//  `node --check` não pega isso (a sintaxe está perfeita) e o Codex gasta uma rodada.
//  Esta regra pega em ~20s, antes de abrir o PR.
//
//  O QUE ELE COBRE: os .js do servidor, os .js de tela e o miolo dos <script> dentro dos
//  .html. Inclui nome usado só em `typeof x === 'function'` — o repo tem 96 guardas dessas,
//  várias na rotina noturna, onde um erro de digitação desliga uma etapa EM SILÊNCIO.
//
//  O QUE ELE NÃO COBRE (não confie como se cobrisse): código dentro de atributo de evento
//  no HTML — onclick, onchange e afins. São 671 no repo. O eslint-plugin-html lê o corpo
//  dos <script>, não os atributos. Um extrator ingênuo de `on*="..."` não resolve porque
//  164 desses casam DENTRO de <script>, em HTML montado por concatenação de string
//  (ex.: onclick="histIrPagina('+(pgAtual-1)+')" na linha 688 do amb-dashboard.html, dentro
//  do <script> que abre na 394) — tentar interpretar isso como JS dá falso positivo, e
//  detector que grita à toa é detector que todo mundo passa a ignorar. Cobrir isso direito
//  pede outro mecanismo: separar os <script> do resto, pegar só os atributos literais e
//  cruzar os nomes chamados com as funções declaradas no arquivo. Fica pra depois.
//
//  Rodar na mão (na raiz do repo):
//     npm install --no-save eslint@9.39.5 eslint-plugin-html@8.1.4 globals@17.11.0
//     npx eslint --no-config-lookup -c .github/eslint-orfaos.mjs .
//     node .github/prova-orfaos-tela.mjs     ← a regra pega process/Buffer/require em CADA arquivo de tela
//  (08/12: o CI usa exatamente estas versões — .github/workflows/verifica.yml; antes instalava eslint@9 e o resto flutuante)
//
//  ⚠️ VERSÕES FIXAS DE PROPÓSITO. A lista NAO_EXISTEM_NO_NODE_18 lá embaixo é uma foto
//  de um release do `globals`; se ele ganhar um global novo do Node 20+ e a versão for
//  flutuante, o nome novo não seria subtraído e passaria batido. Ao subir qualquer uma
//  dessas versões, REGERE a lista com o comando anotado junto dela (Codex #190).
//
//  ⚠️ O eslint 9 pede Node ^18.18 || ^20.9 || >=21.1, e o package.json daqui declara
//  apenas ">=18". Quem estiver num 18.0–18.17 não consegue instalar o eslint, mesmo que
//  a aplicação rode. O CI usa Node 20, então lá funciona. Se for rodar na mão num Node
//  antigo, suba o Node do ambiente — não precisa mexer no piso da aplicação (Codex #190).
// ════════════════════════════════════════════════════════════════════════════════

import fs from "node:fs";
import * as espree from "espree";
import globals from "globals";
import html from "eslint-plugin-html";

/* Lista OFICIAL do pacote `globals`, não escrita na mão: a minha versão anterior
   esquecia global/Response/Headers/EventTarget e os acusaria como órfãos (Codex #190).

   Mas `globals.node` não tem versão: traz nomes que só existem do Node 20/22 em diante,
   e o package.json declara `"node": ">=18"`. Se algum dia isto rodar num 18, um `File` ou
   `CustomEvent` no servidor passaria no detector e quebraria em produção. Então os que
   não existem no 18 saem daqui — nenhum é usado no repo hoje (conferido: os 2 `File` que
   aparecem são o cabeçalho HTTP `X-File-Name`, não o global) (Codex #190).

   ⚠️ Se o piso do package.json subir para 20+, dá pra apagar esta subtração inteira. */
/* Os 22 nomes que `globals.node` traz mas que NÃO existem no Node 18. Esta lista não foi
   escrita de cabeça: foi MEDIDA rodando o Node 18.20.8 de verdade e filtrando
   `globals.node` por `typeof globalThis[nome] === 'undefined'` (descontando require,
   module, exports, __dirname, __filename e arguments, que são escopo de módulo e não
   aparecem em globalThis). Eu tinha escrito na mão antes e errei nos dois sentidos:
   faltavam Crypto e a família Performance, e MessageEvent estava aqui indevidamente —
   ele EXISTE no 18 e virava falso positivo (Codex #190).

   ⚠️ A sonda TEM que rodar de um ARQUIVO .js, nunca com `node -e`: no Node 18 o `-e`
   expõe `globalThis.crypto` como objeto, e `node arquivo.js` reporta undefined. Foi
   exatamente assim que `crypto` escapou da minha primeira medição (Codex #190).

   Pra refazer se o piso mudar, salve como sonda.js e rode NA VERSÃO do piso:
     const g = require('globals');
     const m = new Set(['require','module','exports','__dirname','__filename','arguments']);
     console.log(JSON.stringify(Object.keys(g.node)
       .filter(n => !m.has(n) && typeof globalThis[n] === 'undefined')));
   Se o package.json subir pra 20+, dá pra apagar tudo isto. */
const NAO_EXISTEM_NO_NODE_18 = [
  'CloseEvent', 'crypto', 'Crypto', 'CryptoKey', 'CustomEvent', 'ErrorEvent', 'File',
  'localStorage', 'navigator', 'Navigator', 'PerformanceEntry', 'PerformanceMark',
  'PerformanceMeasure', 'PerformanceObserver', 'PerformanceObserverEntryList',
  'PerformanceResourceTiming', 'QuotaExceededError', 'sessionStorage', 'Storage',
  'SubtleCrypto', 'Temporal', 'URLPattern', 'WebSocket'
];
const SERVIDOR = Object.fromEntries(
  Object.entries(globals.node).filter(([nome]) => !NAO_EXISTEM_NO_NODE_18.includes(nome))
);

/* Tela: SÓ os globais de navegador. Antes eu espalhava os de Node aqui dentro, o que
   deixava passar `process`/`require`/`Buffer` num arquivo de tela — que quebram no
   navegador e são justamente o que este detector existe pra pegar (Codex #190). */
/* Tela: SÓ os globais de navegador. As bibliotecas de CDN NÃO entram aqui — vão em blocos
   por página, mais abaixo. Se `qz` valesse pro repo todo, um `qz` esquecido no admin.html
   do ponto passaria batido e quebraria só no navegador do usuário (Codex #190). */
const TELA = { ...globals.browser };

// 02/12: a montagem do checkout e do mapeamento injeta estes scripts no navegador.
const QZ_PAINEL = "lib/checkout/painel/qz-conexao-painel.js";
const ETIQUETA_PRODUTO = "lib/checkout/painel/etiqueta-produto.js";
// 02/12: o trecho do painel que se atualiza sozinho — painel-galpao.js põe no lugar do marcador, dentro do <script> do painel
const PAINEL_ATUALIZA = "lib/checkout/painel/painel-atualiza-sozinho.js";
const PAINEL_SEPARACAO_WMS = "lib/checkout/painel/painel-separacao-wms.js";
// 07/12: a trava do WMS no finalizar — painel-galpao.js põe junto do trecho da separação, dentro do <script> do painel
const PAINEL_TRAVA_SEPARACAO = "lib/checkout/painel/painel-trava-separacao.js";
// 07/12: o EAN trocado no Bling depois que o pedido foi baixado — painel-galpao.js põe junto do trecho da separação, idem
const PAINEL_EAN_BLING = "lib/checkout/painel/painel-ean-bling.js";
// 08/12: a caixa do 🛒 carrinho do pedido (passo 7d do WMS) — painel-galpao.js põe junto do trecho da separação, idem
const PAINEL_CARRINHO_CAIXA = "lib/checkout/painel/painel-carrinho-caixa.js";
// 24/12: o 📏 do produto que não coube no carrinho — painel-galpao.js põe junto do trecho da separação, idem
const PAINEL_MEDIR_PRODUTO = "lib/checkout/painel/painel-medir-produto.js";
// 11/12: o 🚫 Cancelar NF pela Toolbox (os avisos de venda cancelada) — painel-galpao.js põe junto do trecho da separação, idem
const PAINEL_CANCELAR_NF = "lib/checkout/painel/painel-cancelar-nf.js";
const PAINEL_TAREFAS = "lib/checkout/painel/painel-tarefas.js";
// 15/12 (K1): abrir, imprimir e finalizar só o pedido da tela — painel-galpao.js põe junto do trecho da separação, idem
const PAINEL_PEDIDO_DA_TELA = "lib/checkout/painel/painel-pedido-da-tela.js";
// 21/12: o bipe do produto em mais de um volume (docs/PRODUTO-VOLUMES.md) — painel-galpao.js põe junto do trecho da separação, idem
const PAINEL_VOLUMES = "lib/checkout/painel/painel-volumes.js";
// 24/12: o pedido sem nota fiscal (o aviso, a lista 🧾 e a trava) — painel-galpao.js põe junto do trecho da separação, idem
const PAINEL_SEM_NF = "lib/checkout/painel/painel-sem-nf.js";
const PAINEL_REGIME_NF = "lib/checkout/painel/painel-regime-nf.js";
/* 27/12: o código da coleta do ML à vista quando o e-mail não saiu (vai no mesmo script do painel) */
const PAINEL_CODIGO_COLETA = "lib/checkout/painel/painel-codigo-coleta.js";
// 23/12: o botão 🔌 ON/OFF do conector do Claude (só admin) — painel-galpao.js põe junto do trecho da separação, idem
const PAINEL_CONECTOR_CLAUDE = "lib/checkout/painel/painel-conector-claude.js";
// 26/12: 📦 a saída foi registrada na Expedição? (só admin) — painel-galpao.js e dashboard-modelo.js põem no script de cada tela
const PAINEL_SAIDA_EXPEDICAO = "lib/checkout/painel/painel-saida-expedicao.js";
// 28/12: 🛍️ o que travou o envio da Shopee (só admin) — idem, junto da faixa de cima
const PAINEL_SHOPEE_ENVIO = "lib/checkout/painel/painel-shopee-envio.js";
// 11/12 (WMS v153): o 🏷️ Etiquetar as caixas master — localizacao.js põe no lugar do ETIQUETAR_JS, num <script> da tela (e os testes, no Node)
const ETIQUETAR_GALPAO = "lib/checkout/painel/etiquetar-caixas-galpao.js";
// 11/12 (WMS v155): o 🏷️ sem etiqueta EAN — localizacao.js põe no lugar do SEM_EAN_JS, num <script> da tela (e os testes, no Node)
const SEM_EAN_GALPAO = "lib/checkout/painel/sem-etiqueta-ean-galpao.js";
// 11/12 (Codex, revisão de 11/12): o 🔖 cadastro de caixa que ficou sem resposta — localizacao.js põe no lugar do PENDENTE_JS (e os testes, no Node)
const PENDENTE_GALPAO = "lib/checkout/painel/cadastro-pendente-galpao.js";
// 11/12: 🥛 / 🎨 quanto cada prédio está cheio no 🗺️ Mapa — localizacao.js põe no lugar do OCUPACAO_JS (e os testes, no Node)
const OCUPACAO_MAPA = "lib/checkout/painel/ocupacao-mapa-galpao.js";
// 23/12 (6g4): 📦+🧩 o que vai no ➡️ Mover da posição com caixas fechadas e soltas — localizacao.js põe no lugar do SOLTAS_MOVER_JS (e os testes, no Node)
const SOLTAS_MOVER = "lib/checkout/painel/soltas-mover-galpao.js";
// 24/12: ⚖️📏 o produto sem peso ou sem medida no Bling — localizacao.js põe no lugar do PESO_MEDIDA_JS (e os testes, no Node)
const PESO_MEDIDA = "lib/checkout/painel/peso-medida-galpao.js";
// 01/01/2027: 📏 medir a peça solta como ela está guardada — localizacao.js põe no lugar do MEDIDA_PECA_JS (e os testes, no Node)
const MEDIDA_PECA = "lib/checkout/painel/medida-peca-galpao.js";
// 01/01/2027: 📦 quantas caixas são de verdade — localizacao.js põe no lugar do ACERTAR_CAIXAS_JS (e os testes, no Node)
const ACERTAR_CAIXAS = "lib/checkout/painel/acertar-caixas-galpao.js";
// 01/01/2027: 📦 o aviso das caixas que não caberiam — localizacao.js e caixa-pendente.js põem no lugar do CAIXA_CABE_JS (e os testes, no Node)
const CAIXA_CABE = "lib/checkout/painel/caixa-cabe-galpao.js";
// 03/12: a câmera do celular como leitor — localizacao.js põe no lugar do CAMERA_JS, num <script> da tela
const CAMERA_GALPAO = "lib/checkout/painel/camera-galpao.js";
// 06/12: o som do bipe — separar.js, localizacao.js e contagem.js põem no lugar do SOM_JS, num <script> da tela
const SOM_BIPE = "lib/checkout/painel/som-bipe.js";

/* 29/12/2026 (Codex A343): a tela de vendas é o dashboard.html + as peças dashboard-*.js, montadas num script só por lib/checkout/dashboard-modelo. O que uma
   declara as outras usam, e a lista escrita à mão envelheceria: aqui cada arquivo recebe os nomes que os OUTROS declaram no nível de cima, lidos do código.
   Tirou uma função que outra peça usa? O nome sai da lista e o uso vira órfão, como quando era um arquivo só. */
const DASH_PASTA = "lib/checkout/painel/";
const DASH_RAIZ = new URL("../" + DASH_PASTA, import.meta.url);
const DASH_PECAS = fs.readdirSync(DASH_RAIZ).filter((f) => /^dashboard-.*\.js$/.test(f)).sort();
const nomesDoAlvo = (alvo) => (!alvo ? [] : alvo.type === "Identifier" ? [alvo.name] : alvo.type === "ObjectPattern" ? alvo.properties.flatMap((x) => nomesDoAlvo(x.value || x.argument))
  : alvo.type === "ArrayPattern" ? alvo.elements.flatMap(nomesDoAlvo) : alvo.type === "AssignmentPattern" ? nomesDoAlvo(alvo.left) : nomesDoAlvo(alvo.argument));
const nomesDeCima = (arquivo) => {
  const texto = fs.readFileSync(new URL(arquivo, DASH_RAIZ), "utf8");
  const codigo = arquivo.endsWith(".html") ? [...texto.matchAll(/<script>\n([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n") : texto;
  return espree.parse(codigo, { ecmaVersion: 2022, sourceType: "script" }).body
    .flatMap((n) => (n.type === "FunctionDeclaration" ? [n.id.name] : n.type === "VariableDeclaration" ? n.declarations.flatMap((d) => nomesDoAlvo(d.id)) : []));
};
const DASH_NOMES = Object.fromEntries(["dashboard.html", ...DASH_PECAS].map((f) => [f, nomesDeCima(f)]));
const DASH_BLOCOS = Object.keys(DASH_NOMES).map((f) => ({
  files: [DASH_PASTA + f],
  languageOptions: { globals: Object.fromEntries(Object.keys(DASH_NOMES).filter((o) => o !== f).flatMap((o) => DASH_NOMES[o]).concat("Chart", "saidaExpedicaoLer").map((n) => [n, "writable"])) }   /* Chart: o /comum/chart-4.4.1; saidaExpedicaoLer (26/12): de painel-saida-expedicao.js */
}));

export default [
  /* 28/08: as pastas de EXTENSÃO de navegador ficam fora — usam as APIs chrome/browser e rodam
     noutro ambiente; o detector foi desenhado pros .js do servidor e de tela (ver cabeçalho). */
  /* 26/12: o Chart.js oficial, servido por nós, é código pronto de fora (UMD: testa module/exports/define). Só ESTE arquivo — scripts/teste-dashboard-sem-script-de-fora.js o confere byte a byte. */
  { ignores: ["node_modules/**", "**/node_modules/**", "good-toolbox-extensao/**", "toolbox-extensao/**", "shopee-cookies-extensao/**", "public/comum/chart-4.4.1.umd.js"] },

  /* servidor. O `ignores` aqui é OBRIGATÓRIO: no eslint os blocos se SOMAM, não se
     substituem. Sem ele, um arquivo de public/ casaria com este bloco também e receberia
     os globais de Node de volta — que é justamente o furo do Codex #190. Testado: sem o
     ignores, um process/require/Buffer em public/*.js passa batido. */
  {
    files: ["**/*.js"],
    ignores: ["public/**/*.js", DASH_PASTA + "dashboard-*.js", QZ_PAINEL, ETIQUETA_PRODUTO, PAINEL_ATUALIZA, PAINEL_SEPARACAO_WMS, PAINEL_TRAVA_SEPARACAO, PAINEL_EAN_BLING, PAINEL_CARRINHO_CAIXA, PAINEL_MEDIR_PRODUTO, PAINEL_CANCELAR_NF, PAINEL_TAREFAS, PAINEL_PEDIDO_DA_TELA, PAINEL_SEM_NF, PAINEL_REGIME_NF, PAINEL_CODIGO_COLETA, PAINEL_VOLUMES, PAINEL_CONECTOR_CLAUDE, PAINEL_SAIDA_EXPEDICAO, PAINEL_SHOPEE_ENVIO, ETIQUETAR_GALPAO, SEM_EAN_GALPAO, PENDENTE_GALPAO, OCUPACAO_MAPA, SOLTAS_MOVER, PESO_MEDIDA, MEDIDA_PECA, ACERTAR_CAIXAS, CAIXA_CABE, CAMERA_GALPAO, SOM_BIPE],
    languageOptions: { ecmaVersion: 2022, sourceType: "commonjs", globals: SERVIDOR },
    rules: { "no-undef": ["error", { typeof: true }] }
  },

  // arquivos de tela servidos direto
  {
    files: ["public/**/*.js", DASH_PASTA + "dashboard-*.js", QZ_PAINEL, ETIQUETA_PRODUTO, PAINEL_ATUALIZA, PAINEL_SEPARACAO_WMS, PAINEL_TRAVA_SEPARACAO, PAINEL_EAN_BLING, PAINEL_CARRINHO_CAIXA, PAINEL_MEDIR_PRODUTO, PAINEL_CANCELAR_NF, PAINEL_TAREFAS, PAINEL_PEDIDO_DA_TELA, PAINEL_SEM_NF, PAINEL_REGIME_NF, PAINEL_CODIGO_COLETA, PAINEL_VOLUMES, PAINEL_CONECTOR_CLAUDE, PAINEL_SAIDA_EXPEDICAO, PAINEL_SHOPEE_ENVIO, ETIQUETAR_GALPAO, SEM_EAN_GALPAO, PENDENTE_GALPAO, OCUPACAO_MAPA, SOLTAS_MOVER, PESO_MEDIDA, MEDIDA_PECA, ACERTAR_CAIXAS, CAIXA_CABE, CAMERA_GALPAO, SOM_BIPE],
    languageOptions: { ecmaVersion: 2022, sourceType: "script", globals: TELA },
    rules: { "no-undef": ["error", { typeof: true }] }
  },

  /* Script DENTRO do HTML. É onde mora a maior parte do código de tela — os painel.html
     e os dashboard.html passam de 2.000 linhas cada. Sem isto, o comando lá em cima diria
     "repo inteiro" cobrindo só metade dele (Codex #190). */
  {
    files: ["**/*.html"],
    plugins: { html },
    languageOptions: { ecmaVersion: 2022, sourceType: "script", globals: TELA },
    rules: { "no-undef": ["error", { typeof: true }] }
  },

  /* ─── Bibliotecas de CDN, liberadas SÓ na página que carrega cada uma ───────────────
     Cada bloco abaixo foi conferido contra o <script src> real do arquivo. Liberar pro
     repo todo criaria falso negativo: um `qz` esquecido em public/ponto/admin.html
     passaria no detector e quebraria no navegador (Codex #190).
     Se a biblioteca sair do HTML, TIRE o bloco — senão o nome fica desprotegido calado. */
  { // Funções que incluirImpressao injeta nos dois modelos, antes de servir o HTML
    files: ["lib/checkout/painel/painel-galpao.html", "lib/checkout/painel/localizacao.html"],
    languageOptions: { globals: { setupQZ: "readonly", imprimirEtiquetaProduto: "readonly", escolherImpressoraEtiqueta: "readonly", qz: "readonly" } }   /* (10/12, v142: o 🖨️ do Mapeamento usa a escolha da impressora da peça) */
  },
  { // 03/12: botaoCamera vem de camera-galpao.js, posto no lugar do CAMERA_JS antes do <script> da tela (localizacao.js)
    files: ["lib/checkout/painel/localizacao.html", "lib/checkout/painel/separar.html", "lib/checkout/painel/guardar.html", "lib/checkout/painel/caixa-codigo.html"],   /* 05/12: a separação pela posição usa a mesma câmera (separar.js); 07/12: e o 📥 Guardar (guardar.js); 10/12: a 🔖 Caixas com código (caixa-codigo.js) */
    languageOptions: { globals: { botaoCamera: "readonly" } }
  },
  { // 07/12 (WMS v120): EanBling vem de ean-bling-galpao.js, posto no lugar do EAN_BLING_JS (localizacao.js)
    files: ["lib/checkout/painel/localizacao.html", "lib/checkout/painel/caixa-codigo.html"],   /* (10/12, v144: e a 🔖 Caixas com código) */
    languageOptions: { globals: { EanBling: "readonly" } }
  },
  { // 09/12 (WMS v138): MedidaCaixa vem de caixa-medida-galpao.js, posto no lugar do CAIXA_MEDIDA_JS (localizacao.js, caixa-pendente.js)
    files: ["lib/checkout/painel/localizacao.html", "lib/checkout/painel/caixa-pendente.html", "lib/checkout/painel/caixa-codigo.html"],   /* (10/12, v144: e a 🔖 Caixas com código) */
    languageOptions: { globals: { MedidaCaixa: "readonly" } }
  },
  { // 01/01/2027: CaixaCabe vem de caixa-cabe-galpao.js, posto no lugar do CAIXA_CABE_JS (caixa-pendente.js; o Mapeamento, lá embaixo)
    files: ["lib/checkout/painel/caixa-pendente.html"],
    languageOptions: { globals: { CaixaCabe: "readonly" } }
  },
  { // 06/12: somBipe vem de som-bipe.js, posto no lugar do SOM_JS (a câmera só usa se a tela tem: typeof)
    files: ["lib/checkout/painel/localizacao.html", "lib/checkout/painel/separar.html", "lib/checkout/painel/contagem.html", "lib/checkout/painel/guardar.html", "lib/checkout/painel/caixa-codigo.html", CAMERA_GALPAO, "lib/checkout/painel/repor.html"],   /* (10/12, v144: e a 🔖 Caixas com código; 18/12: e a ⬇️ Reposição) */
    languageOptions: { globals: { somBipe: "readonly" } }
  },
  { // qz-conexao-painel usa o status da tela e, quando presente, a biblioteca sha256 do checkout
    files: [QZ_PAINEL],
    languageOptions: { globals: { qzUI: "readonly", qz: "readonly", sha256: "readonly" } }
  },
  { // o trecho usa o que o painel declara (o $, o pedido aberto, a caixa aberta e a impressão digital DESTE painel)
    files: [PAINEL_ATUALIZA],
    languageOptions: { globals: { $: "readonly", pedidoAtual: "readonly", modalAberto: "readonly", PAINEL_VERSAO: "readonly" } }
  },
  { // 06/12: o trecho da 📋 Lista de Separação com o WMS usa o que o painel declara (a chave do WMS, o post e o escape; e o abrir
    // da gaveta, que o #separacao chama)
    files: [PAINEL_SEPARACAO_WMS],
    languageOptions: { globals: { WMS_LIGADO: "readonly", postJson: "readonly", esc: "readonly", abrirSeparacao: "readonly", pedidoAtual: "readonly", renderItens: "readonly" } }
  },
  { // 07/12: a trava do WMS no finalizar usa o que o painel declara (a chave do WMS, as chamadas, o escape, o admin e o aviso)
    files: [PAINEL_TRAVA_SEPARACAO],
    languageOptions: { globals: { WMS_LIGADO: "readonly", api: "readonly", $: "readonly", esc: "readonly", souAdmin: "readonly", postJson: "readonly", toast: "readonly", pedidoAtual: "readonly", beep: "readonly", caixasDaFinalizacao: "readonly", caixaRecusadaNaFinalizacao: "readonly" } }   /* (25/12, A011: a caixa do 🛒 carrinho, antes de imprimir — painel-carrinho-caixa.js) */
  },
  { // 07/12: o EAN trocado no Bling usa o que o painel declara (o pedido aberto, a chamada, o bipe e o desenho das peças)
    files: [PAINEL_EAN_BLING],
    languageOptions: { globals: { pedidoAtual: "readonly", $: "readonly", api: "readonly", beep: "readonly", toast: "readonly", normSku: "readonly", renderItens: "readonly", onScan: "readonly" } }
  },
  { // 08/12: a caixa do 🛒 carrinho usa o que o painel declara (a chave do WMS, a chamada, o pedido aberto e o escape)
    files: [PAINEL_CARRINHO_CAIXA],
    languageOptions: { globals: { WMS_LIGADO: "readonly", api: "readonly", pedidoAtual: "readonly", $: "readonly", esc: "readonly", beep: "readonly", toast: "readonly", listaCache: "readonly", selecionar: "readonly", onBusca: "readonly", medirDoPedido: "readonly", medirNoBipe: "readonly", onScan: "readonly", renderItens: "readonly" } }   /* (11/12, item 4 parte B: o bipe da caixa — o som, o aviso, a fila, abrir o pedido e a busca do painel) */
  },
  { // 24/12: o 📏 do que não coube usa o que o painel declara
    files: [PAINEL_MEDIR_PRODUTO],
    languageOptions: { globals: { pedidoAtual: "readonly", $: "readonly", esc: "readonly", beep: "readonly", toast: "readonly", norm: "readonly", postJson: "readonly" } }
  },
  { // 11/12 (WMS v153): o 🏷️ Etiquetar usa o que o 📍 Mapeamento declara (a posição aberta, a vez da tela, as chamadas, o recarregar,
    // o um envio por vez, a dona, o inventário e a 📏); `module` só no Node (os testes)
    files: [ETIQUETAR_GALPAO],
    languageOptions: { globals: { atual: "readonly", vezTela: "readonly", esc: "readonly", msg: "readonly", api: "readonly", apiComPosse: "readonly", recarregar: "readonly",
      umEnvio: "readonly", carregarTudo: "readonly", INV: "readonly", MedidaCaixa: "readonly", mostrarUltimo: "readonly", module: "readonly" } }
  },
  { // 11/12 (WMS v155): o 🏷️ sem etiqueta EAN usa o que o 📍 Mapeamento declara (a posição aberta, a vez da tela, as chamadas, o
    // recarregar, o um envio por vez, a data); `module` só no Node (os testes)
    files: [SEM_EAN_GALPAO],
    languageOptions: { globals: { atual: "readonly", vezTela: "readonly", esc: "readonly", msg: "readonly", api: "readonly", recarregar: "readonly",
      umEnvio: "readonly", quando: "readonly", module: "readonly" } }
  },
  { // 11/12 (Codex, revisão de 11/12): o 🔖 cadastro pendente usa a chamada e a 📏 que o 📍 Mapeamento declara; `module` só no Node (os testes)
    files: [PENDENTE_GALPAO],
    languageOptions: { globals: { api: "readonly", MedidaCaixa: "readonly", MOD: "readonly", module: "readonly" } }
  },
  { // 11/12: a ocupação do 🗺️ Mapa; `module` só no Node (os testes)
    files: [OCUPACAO_MAPA],
    languageOptions: { globals: { module: "readonly" } }
  },
  { // 23/12 (6g4): o "o que vai" do ➡️ Mover (peça pura); `module` só no Node (os testes)
    files: [SOLTAS_MOVER],
    languageOptions: { globals: { module: "readonly" } }
  },
  { // 24/12: o 📥 Guardar da nota também injeta a peça do peso e da medida (guardar.js)
    files: ["lib/checkout/painel/guardar.html"],
    languageOptions: { globals: { PesoMedida: "readonly" } }
  },
  { // 24/12: o peso e a medida do produto usa o que a tela declara
    files: [PESO_MEDIDA],
    languageOptions: { globals: { api: "readonly", dono: "readonly", donoUrl: "readonly", INV: "readonly", module: "readonly" } }
  },
  { // 01/01/2027: o 📏 medir a peça usa o que o 📍 Mapeamento declara; `module` só no Node (os testes)
    files: [MEDIDA_PECA, ACERTAR_CAIXAS, CAIXA_CABE],
    languageOptions: { globals: { MedidaCaixa: "readonly", api: "readonly", atual: "readonly", dono: "readonly", esc: "readonly", msg: "readonly", quando: "readonly", recarregar: "readonly", umEnvio: "readonly", vezTela: "readonly", $: "readonly", module: "readonly" } }
  },
  { // e a tela que injeta eles chama o Etiquetar (a linha do produto e o clique "etq-…") e, v155, o SemEan (o check, a linha e o "ean-…"); e o Pendente
    files: ["lib/checkout/painel/localizacao.html"],
    languageOptions: { globals: { Etiquetar: "readonly", SemEan: "readonly", Pendente: "readonly", OcupacaoMapa: "readonly", OQueVai: "readonly", PesoMedida: "readonly", MedidaPeca: "readonly", AcertarCaixas: "readonly", CaixaCabe: "readonly" } }
  },
  { // 11/12 (passo 8 do WMS): as 📋 tarefas do estoquista usam o que o painel declara (o WMS ligado, o operador, as chamadas, o aviso)
    files: [PAINEL_TAREFAS],
    languageOptions: { globals: { WMS_LIGADO: "readonly", opAtual: "readonly", api: "readonly", postJson: "readonly", esc: "readonly", toast: "readonly" } }
  },
  {
    files: [PAINEL_CODIGO_COLETA],
    languageOptions: { globals: { $: "readonly", esc: "readonly", toast: "readonly" } },
  },
  {
    /* 01/01/2027: a nota que saiu no regime errado (o quadro vermelho do painel) */
    files: [PAINEL_REGIME_NF],
    languageOptions: { globals: { souAdmin: "readonly" } },
  },
  { // 24/12: o pedido sem nota usa o que o painel declara (a lista, quem é admin, o link do Bling, as chamadas e o aviso)
    files: [PAINEL_SEM_NF],
    languageOptions: { globals: { filtroMkt: "writable", MKT: "readonly", linkBlingPedido: "readonly", esc: "readonly", souAdmin: "readonly", toast: "readonly", listaCache: "readonly", prompt: "readonly", postJson: "readonly", carregarLista: "readonly" } }
  },
  { // 23/12: o botão do conector do Claude usa o que o painel declara (quem é admin e o aviso)
    files: [PAINEL_CONECTOR_CLAUDE],
    languageOptions: { globals: { souAdmin: "readonly", toast: "readonly" } }
  },
  { // 26/12: o aviso da saída usa o esc() das duas telas e, no checkout, quem é admin (no dashboard ele confere com typeof)
    files: [PAINEL_SAIDA_EXPEDICAO],
    languageOptions: { globals: { shopeeEnvioLer: "readonly", souAdmin: "readonly", esc: "readonly" } }
  },
  {
    files: [PAINEL_SHOPEE_ENVIO],
    languageOptions: { globals: { souAdmin: "readonly", esc: "readonly" } }
  },
  { // 21/12: o bipe do produto em mais de um volume usa o que o painel declara (o pedido aberto, o campo, o código, o som, o aviso, o desenho)
    files: [PAINEL_VOLUMES],
    languageOptions: { globals: { pedidoAtual: "readonly", $: "readonly", norm: "readonly", normSku: "readonly", esc: "readonly", beep: "readonly", toast: "readonly", renderItens: "readonly", buscaProd: "readonly", postJson: "readonly", fazerBusca: "readonly" } }
  },
  { // 15/12 (K1): o pedido da tela usa (e troca) o que o painel declara — o pedido aberto, a etiqueta dele, as chamadas, o desenho e a impressão
    files: [PAINEL_PEDIDO_DA_TELA],
    languageOptions: { globals: { pedidoAtual: "writable", zplAtual: "writable", listaCache: "writable", estoqueSaldos: "writable", estoqueCheckout: "writable", estoqueCarregado: "writable", modoFinalizando: "writable",
      api: "readonly", postJson: "readonly", opAtual: "readonly", toast: "readonly", renderLista: "readonly", prepararPedido: "readonly", renderDetail: "readonly", alertaFragil: "readonly", carregarEstoque: "readonly",
      caixaDoCarrinho: "readonly", posicoesDoPedido: "readonly", carregarLista: "readonly", WMS_LIGADO: "readonly", faltaLocalizacao: "readonly", abrirPopupLocalizacao: "readonly", travaSeparacao: "readonly", travaSemNF: "readonly", ehPedidoMadeira: "readonly",
      modoEtiqueta: "readonly", imprimirMadeiraZebra: "readonly", abrirConfirmacao: "readonly", abrirAbaImpressao: "readonly", imprimirEtiquetaZebra: "readonly", imprimirEtiqueta: "readonly",
      fecharConfirmacao: "readonly", caixasDaFinalizacao: "readonly", caixaRecusadaNaFinalizacao: "readonly", mostrarPlaceholder: "readonly" } }
  },
  { // 11/12: o 🚫 Cancelar NF usa o que o painel declara (o admin, o aviso, as travas e as chamadas dos dois avisos de cancelados)
    files: [PAINEL_CANCELAR_NF],
    languageOptions: { globals: { souAdmin: "readonly", toast: "readonly", _cmFazendo: "readonly", _cbConferi: "readonly", _cbPedir: "readonly", _cbNotaML: "readonly", _cbOcorrenciaBling: "readonly", _cmResolver: "readonly", carregarLista: "readonly", checarCancBling: "readonly", checarCancMkt: "readonly" } }
  },
  { // a seleção padrão vem do checkout; no mapeamento o botão sempre passa o próprio produto
    files: [ETIQUETA_PRODUTO],
    languageOptions: { globals: { qz: "readonly", conectarQZ: "readonly", toast: "readonly", buscaProd: "readonly" } }
  },
  { // js-sha256 0.11.0 do checkout
    files: ["lib/checkout/painel/painel-galpao.html"],   /* 27/10: as três empresas servem a peça única */
    plugins: { html },
    languageOptions: { globals: { sha256: "readonly", avisoRegimeNF: "readonly", travaSemNF: "readonly", dicaSemNF: "readonly", cardsSemNF: "readonly", semNFCache: "readonly", avisoSemNF: "readonly", guardarSemNF: "readonly", codigoDaColeta: "readonly", volumesCaixasHtml: "readonly", bipeDeVolume: "readonly", conectorClaudeLer: "readonly", saidaExpedicaoLer: "readonly", conectorClaudeTrocar: "readonly", qtdDepoisDoVolume: "readonly", prepararVolumesDaPeca: "readonly", volumesDaPecaHtml: "readonly", maisUmComVolumes: "readonly", verVersaoDoPainel: "readonly", tarefasNoVazio: "readonly", abrirTarefas: "readonly", carregarPosWms: "readonly", locSepHtml: "readonly", locDoPedidoHtml: "readonly", temLocSep: "readonly", travaSeparacao: "readonly", abrirAbaImpressao: "readonly", avisoAbaBloqueada: "readonly", eanTalvezTrocado: "readonly", caixaDoCarrinho: "readonly", posicoesDoPedido: "readonly", htmlCaixaDoCarrinho: "readonly", caixaNoBipe: "readonly", caixaCod: "readonly", caixaNoBusca: "readonly", caixasDaFinalizacao: "readonly", caixaRecusadaNaFinalizacao: "readonly", pedidoNaTela: "readonly", zplDe: "readonly", cancelarAberturas: "readonly", pedidoAbrindo: "readonly", zplDoId: "writable", liberarReserva: "readonly", pararHeartbeat: "readonly", iniciarHeartbeat: "readonly", selecionar: "readonly", finalizar: "readonly", confirmarFinalizar: "readonly", reimprimirModal: "readonly" } }   /* (15/12, K1: pedidoNaTela, zplDe, a reserva, selecionar, finalizar, confirmarFinalizar e reimprimirModal, de painel-pedido-da-tela.js) — 02/12: verVersaoDoPainel vem de painel-atualiza-sozinho.js, posto no lugar do marcador; 06/12: carregarPosWms, locSepHtml e temLocSep, de painel-separacao-wms.js, idem; 07/12: travaSeparacao, de painel-trava-separacao.js; 08/12: caixaDoCarrinho e htmlCaixaDoCarrinho, de painel-carrinho-caixa.js; 14/12 (R03): caixasDaFinalizacao e caixaRecusadaNaFinalizacao, idem */
  },
  /* 26/12: as bibliotecas prontas servidas por nós (UMD: testam module/exports/define); scripts/teste-telas-sem-script-de-fora.js as confere byte a byte */
  { ignores: ["public/comum/terceiros/**"] },
  { // qz-tray 2.2.6 (impressão das etiquetas de endereço — 30/11; esta tela não carrega o js-sha256)
    files: ["lib/checkout/painel/enderecos.html"],
    plugins: { html },
    languageOptions: { globals: { qz: "readonly" } }
  },
  ...DASH_BLOCOS,
  { // html5-qrcode 2.3.8 (leitor de código no celular)
    files: ["public/estoque/celular.html", "public/estoque-girassol/celular.html"],
    plugins: { html },
    languageOptions: { globals: { Html5Qrcode: "readonly", Html5QrcodeSupportedFormats: "readonly" } }
  },
  { // xlsx 0.18.5 — o <script src> está no index.html, o uso está no app.js da mesma pasta
    files: ["public/fragil/**"],
    plugins: { html },
    languageOptions: { globals: { XLSX: "readonly" } }
  }
];
