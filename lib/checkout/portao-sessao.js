'use strict';
/* 15/11 — O PORTÃO DE SESSÃO DO CHECKOUT, UM PRAS TRÊS (Fase 3, passo 5 do plano multiloja: "a lista de rotas públicas de
   cada empresa vira configuração").

   Era um bloco de ~45 linhas escrito à mão dentro do `routes` de cada empresa, igual nas três a menos da LISTA de rotas
   públicas (as que a tela de login precisa, os scripts do painel e as rotas que validam a própria credencial). O que
   ele faz, na ordem de sempre:
     1. só age nas rotas DESTE módulo (o prefixo da empresa) — o resto do servidor não é dele;
     2. deixa passar o que é PÚBLICO: a lista comum (abaixo), as exceções que a empresa declara em
        lib/checkout/config-empresa (`portao.publicasExtras`), o callback do OAuth, a rota com chave da Toolbox e as
        rotas que o porteiro CENTRAL do servidor já cobre (lib/http/rotas-protegidas — Codex F01, 01/11: a mesma regra,
        pra /pedido/debugging/123 não escapar dos dois porteiros);
     3. todo o RESTO exige sessão de operador (cookie) — ou a ADMIN_KEY como credencial (Codex PR#38: o fluxo `?k=` do
        dashboard chama /historico-longo, /previsao-vendas… e morria no 401 antes de a guarda própria delas ver a chave);
        cada rota de dados continua revalidando (chave OU sessão admin) por conta própria;
     4. sem nada: 401 "Sessão necessária. Faça login." — e o pedido PARA aqui. 03/12: menos quando é a PÁGINA de uma tela do
        galpão (GET do Mapeamento, dos Endereços ou do Aprovar, na empresa com o WMS ligado): aí o 401 vem com a TELA DE
        ENTRAR (lib/checkout/painel/entrar-galpao) — o dono: "será q tem como eles entrarem direto pela tela do mapeamento
        ou tem sempre q vir pelo checkout offline?". Os DADOS dessas telas continuam no 401 de sempre.

   ⚠️ As listas são DADO, não gosto: mudar uma rota de pública pra protegida (ou o contrário) muda quem consegue abrir o
   quê. A peça reproduz exatamente o que cada arquivo fazia (scripts/teste-portao-sessao.js confere a lista de cada
   empresa contra a que estava no arquivo dela, caminho por caminho). O que difere entre as três — e por quê — está
   anotado em config-empresa; nivelar é decisão do dono, rota a rota, não deste passo. */

/* públicas nas TRÊS (sem o prefixo da empresa): a raiz e o painel; a tela de login e o que ela precisa; os scripts
   compartilhados do painel (02/10, lição do #582: o `<script src>` não leva a querystring da página, e sem isto quem
   abre por `?k=` toma 401 e a seção some — os DADOS seguem exigindo sessão ou chave, nas rotas deles); e as rotas que
   têm guarda PRÓPRIA (QZ, lote de DANFEs, dashboard). 29/12: a /nf-travadas SAIU daqui — a leitura não tinha guarda nenhuma, e
   qualquer visitante via o número da nota e da venda; agora é de quem está logado (ou com a chave, no cabeçalho). */
const PUBLICAS_COMUNS = [
  '', '/', '/painel',
  '/login', '/operadores', '/health', '/saude',
  '/js/plano-compra.js', '/js/previsao-vendas.js', '/js/ferramentas-custo.js', '/js/devolucoes-ml.js',
  '/js/despesas-shopee.js', '/js/ficha-produto.js', '/js/chat-analise.js', '/js/manutencao.js',
  '/js/ml-financeiro.js', '/js/nf-local.js',
  '/qz-cert',   /* o certificado é público; o /qz-sign SAIU da lista em 15/11 (Codex P2-2): assinar pedido do QZ exige quem está logado */
  /* 15/11 (rotas-cópia → lib/checkout/rotas-pwa): o ícone e o manifesto do app são o NOME e a IMAGEM do atalho — o navegador
     busca o manifesto SEM cookie (fetch sem credencial, por padrão) e o Android busca o ícone fora da sessão ao instalar o
     atalho; atrás do portão eles saíam 401 e o atalho ficava sem ícone. Não carregam dado nenhum. */
  '/icone.png', '/manifest.webmanifest',
  '/danfes-lote',     /* 30/10: guard próprio (sessão de admin; sem ela, volta pro painel) */
  '/dashboard',       /* Codex PR#38: auth PRÓPRIA na rota (sessão ADMIN ou ?k=) — o gate barrava o ?k= sem cookie */
  '/dre', '/dre-configuracao', '/dre-lancamentos', '/dre-notas', '/dre-venda', '/financas',   /* 23/12: as páginas do DRE (sem dado nenhum) com auth PRÓPRIA na rota, como o /dashboard: sem sessão de admin volta pro painel */
  '/estoque-foto',   /* 24/12: a página da foto do estoque (sem dado nenhum), igual à do DRE */
  '/agentes',   /* 25/12: a página dos agentes vendedores (sem dado nenhum), idem */
];

const Operadores = require('./operadores');
const ERRO_SEM_SESSAO = { ok: false, erro: 'Sessão necessária. Faça login.' };
/* 03/12 — as PÁGINAS das telas do galpão que abrem com a tela de entrar (o caminho sem o prefixo → o nome da tela): as do
   menu do galpão (painel/atalhos-galpao › TELAS — uma lista só), menos o 🛒 Checkout, que é público e tem o login dele */
const PAGINAS_COM_ENTRAR = {};
for (const [id, rotulo, caminho] of require('./painel/atalhos-galpao').TELAS) if (id !== 'painel') PAGINAS_COM_ENTRAR[caminho] = rotulo;

/* a lista pública completa da empresa, com o prefixo — pra quem quiser conferir (o teste, um diagnóstico) */
function publicasDe(cfg) {
  const extras = (cfg && cfg.portao && Array.isArray(cfg.portao.publicasExtras)) ? cfg.portao.publicasExtras : [];
  const prefixo = '/' + cfg.modulo;
  return PUBLICAS_COMUNS.concat(extras).map((s) => prefixo + s);
}

/* o cabeçalho Cookie sem o da sessão (os outros ficam) */
const RE_SESSAO = new RegExp('(^|;\\s*)' + require('./sessao-operador').SESS_COOKIE + '=[^;]*', 'g');
function semSessao(cookie) { return String(cookie || '').replace(RE_SESSAO, '').replace(/^;\s*/, ''); }

/* criar(empresa, pecas) → portao(req, res, p, urlObj): devolve TRUE quando BARROU (o 401 já foi respondido; o
   chamador retorna), FALSE quando o pedido pode seguir (e, se houve credencial, req._op / req._admKey estão postos). */
function criar(empresa, pecas, opts) {
  const P = pecas || {};
  const cfg = require('./config-empresa').configCheckout(empresa, opts);
  for (const n of ['validarSessao', 'lerChaveAdmin', 'json']) {
    if (typeof P[n] !== 'function') throw new Error('lib/checkout/portao-sessao (' + cfg.id + '): falta a peça ' + n);
  }
  const RP = P.rotasProtegidas || require('../http/rotas-protegidas');
  const prefixo = '/' + cfg.modulo;
  const publicas = new Set(publicasDe(cfg));
  return function portao(req, res, p, urlObj) {
    if (typeof p !== 'string' || !p.startsWith(prefixo)) return false;   /* não é rota deste módulo */
    /* 26/12 (Codex #1983): quem saiu da lista da empresa perde o acesso na hora — em TODA rota do módulo, também nas públicas que
       conferem a sessão por conta própria (o /dashboard, o /danfes-lote…): a sessão dele sai do pedido aqui, antes de qualquer rota */
    if (req.headers['cookie']) {
      const quem = P.validarSessao(req.headers['cookie'], undefined, cfg.tag);   /* a sessão de OUTRA empresa também sai do pedido */
      if (!quem || !Operadores.segueCadastrado(process.env[cfg.tag + '_OPERADORES'], quem)) req.headers.cookie = semSessao(req.headers['cookie']);
    }
    if (publicas.has(p) || RP.ehCallbackOAuth(p) || RP.ehRotaChaveToolbox(p) || RP.ehRotaCentralAdmin(p)) return false;
    const op = P.validarSessao(req.headers['cookie']);
    if (op) { req._op = op; return false; }
    const k = P.lerChaveAdmin(req, urlObj);
    if (process.env.ADMIN_KEY && k === process.env.ADMIN_KEY) { req._op = 'admin-key'; req._admKey = true; return false; }
    const resto = p.slice(prefixo.length);
    const tela = req.method === 'GET' && cfg.galpao !== false && Object.prototype.hasOwnProperty.call(PAGINAS_COM_ENTRAR, resto) ? PAGINAS_COM_ENTRAR[resto] : null;
    if (tela) {
      res.writeHead(401, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(require('./painel/entrar-galpao').renderizar({ prefixo, tela, empresa: cfg.nomeCurto || cfg.nomeEmpresa || '' }));
      return true;
    }
    P.json(res, 401, Object.assign({}, ERRO_SEM_SESSAO));
    return true;
  };
}

module.exports = { criar, publicasDe, PUBLICAS_COMUNS, ERRO_SEM_SESSAO, PAGINAS_COM_ENTRAR };
