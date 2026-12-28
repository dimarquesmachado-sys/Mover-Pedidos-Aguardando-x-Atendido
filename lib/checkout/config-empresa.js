'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   CONFIGURAÇÃO DO CHECKOUT POR EMPRESA (19/10/2026) — Fase 3 do plano multiloja ("estrangular o checkout").

   O dono: "tem que ir fazendo lib multiempresa... assim não rola" (ligar CNPJ novo no checkout não pode ser copiar a
   pasta e ajustar). Até aqui, cada pasta de checkout escrevia À MÃO o que é dela pra cada peça compartilhada — que env
   ler, que loja da Shopee, que empresa na Magalu, que conta do TikTok, que gerenciador de token do ML. Agora isso sai
   DAQUI, do mesmo jeito que o fiscal já faz (lib/empresas/registro + montar-empresa):
     · empresa NOVA não escreve nada: segue a CONVENÇÃO — envs <PREFIXO>BKP_X (prefixo do contrato) caindo na X sem
       prefixo e depois no padrão; lojas (Shopee, Magalu, TikTok) = o id canônico; token do ML = <id>/mlTokenManager;
     · as três antigas têm nomes HISTÓRICOS (a Girassol nasceu sem prefixo, a AMB lê a URL da Shopee só com prefixo...)
       e declaram as EXCEÇÕES abaixo — exatamente o que cada pasta fazia, conferido linha a linha pelo teste
       (scripts/teste-config-empresa-checkout.js): mudar uma exceção muda o comportamento, então ela é dado, não gosto.
   ───────────────────────────────────────────────────────────────────────────── */

const URL_SHOPEE_PADRAO = 'https://girassol-shopee-sync-organizar-envio.onrender.com';
/* 17/11: o horário da MADRUGADA de uma empresa nova (cron, fuso do serviço: America/Sao_Paulo) — depois das três
   (03:30, 03:45, 04:00) e antes do galpão abrir (06:00), que é quando a cota do Bling volta a ser do galpão */
const MADRUGADA_PADRAO = '30 4 * * *';

/* id canônico → o que difere da convenção (só o que difere) */
const HISTORICO = {
  girassol: {
    tag: 'GIRABKP', modulo: 'girassol-backup-offline', mlTokenManager: 'girassol/mlTokenManager',
    magaluPct: 14.8,   /* 24/12: a tela de Condições comerciais que o dono colou (Moda e Relógios 18%, Serviços 40%, todo o resto 14,80%) */
    nomeCurto: 'Girassol',   /* 17/11: o nome nas páginas de admin (o lote de etiquetas) — o que o arquivo dela escrevia */
    /* 02/12: a VIZINHA no galpão (lib/checkout/galpao-vizinha) — a GOOD vai ser incorporada pela Girassol (o dono: "em
       1/1/2027 será tudo Girassol mesmo, uma coisa só"): o WMS de uma procura, mostra e lança também os produtos da outra */
    galpaoVizinha: 'good',
    expedicao: true,   /* 26/12: ela bipa a saída no app de Expedição (o outro serviço) — o admin vê se bipou: lib/checkout/rotas-expedicao-saida */
    /* 17/11: a MADRUGADA (lib/checkout/noturna-empresa) — o horário que o arquivo dela sempre agendou (as três em
       sequência, 15 min entre a Girassol e a AMB e entre a AMB e a GOOD, antes do galpão abrir) */
    madrugada: '30 3 * * *',
    vendasDia: {
      magEmpresa: { envs: ['MAGALU_EMPRESA'] },
      shopeeUrl:  { envs: ['SHOPEE_SYNC_URL'] },
      shopeeKey:  { envs: ['SHOPEE_SYNC_KEY'] },
      shopeeLoja: { envs: [] },
    },
    /* a varredura de cancelados da Girassol sempre leu com o prefixo GBO_ (e cai na sem prefixo nas compartilhadas) */
    /* 21/10: o canário da Girassol sempre perguntou à Shopee só com a SHOPEE_SYNC_KEY; e só ela tem o importador do ML
       que o conserto do canário usa pra reimportar a venda que não chegou (girassol/importarPedido) */
    canario: { shopeeKey: { envs: ['SHOPEE_SYNC_KEY'] } },
    importarPedido: 'girassol/importarPedido',
    /* 15/11: o PORTÃO DE SESSÃO (lib/checkout/portao-sessao) — rotas públicas ALÉM das comuns, exatamente as que o
       arquivo da Girassol listava (auth PRÓPRIA na rota, Codex PR#38: /historico em camadas; /ml-billing-resumo admin) */
    portao: { publicasExtras: ['/historico', '/ml-billing-resumo', '/shopee-devolucao', '/shopee-semear'] },   /* 16/11: as duas da sessão da Shopee (peça das três; checam a própria credencial) */
    /* 22/10: a OLIST (encerrada por volta de abr/mai-2026) — o Bling não guarda a taxa nem o frete dela. A Girassol
       vendia por ela: ~22% sobre os produtos (do Jodda) e motoboy R$ 12/pedido (o dono). Loja dela no Bling: 203301094 */
    olist: { taxaPct: 22, freteReais: 12, lojaBling: '203301094' },
    cancelados: {
      shopeeUrl:  { envs: ['GBO_SHOPEE_SYNC_URL', 'SHOPEE_SYNC_URL'] },
      shopeeKey:  { envs: ['GBO_SHOPEE_SYNC_KEY', 'SHOPEE_SYNC_KEY'] },
      shopeeLoja: { envs: ['GBO_SHOPEE_SYNC_LOJA'] },
    },
    /* 16/11: a fase direta da venda do dia da Girassol sempre leu com o prefixo GBO_ (como os cancelados) */
    faseDireta: {
      shopeeUrl:  { envs: ['GBO_SHOPEE_SYNC_URL', 'SHOPEE_SYNC_URL'] },
      shopeeKey:  { envs: ['GBO_SHOPEE_SYNC_KEY', 'SHOPEE_SYNC_KEY'] },
      shopeeLoja: { envs: ['GBO_SHOPEE_SYNC_LOJA'] },
    },
    fotosIa: { pasta: 'girassol-drive-imagens', sessao: 'girimg_token' },   /* 28/12: a tela Criar fotos dela (🖼️ Fotos IA na barra) */
    /* 15/11 (cabeça comum do routes): o /descobrir-ids — exatamente o que o arquivo da Girassol declarava (ela nasceu sem
       prefixo: SITUACAO_AGUARDANDO e ME_LOJA_IDS; sem a situação de despachados). Os padrões são os do código dela (base.js) */
    descobrirIds: { rotulo: 'GIRASSOL',
      envNomes: { atendido: 'GIRABKP_SIT_ATENDIDO', verificado: 'GIRABKP_SIT_VERIFICADO', aguardando: 'SITUACAO_AGUARDANDO', meLojaIds: 'ME_LOJA_IDS' },
      padroesEnv: { GIRABKP_SIT_ATENDIDO: '9', GIRABKP_SIT_VERIFICADO: '24', SITUACAO_AGUARDANDO: '745122' }, padroesExtras: { ME_LOJA_IDS: '203146903' } },
  },
  ambtotal: {
    tag: 'AMBBKP', modulo: 'amb-checkout-offline', mlTokenManager: 'ambtotal/mlTokenManager', loja: 'amb',
    nomeCurto: 'AMB',   /* 17/11: o nome nas páginas de admin — o que o arquivo dela escrevia */
    /* 01/12: o WMS DO GALPÃO (🏷️ Endereços, 📍 Localização, ✅ Aprovar contagem) DESLIGADO pra AMB. O dono: "o estoque da
       ambtotal hoje não fica na good ou girassol. Precisa inutilizar pra lá o wms por hora. Mas ano que vem a ideia é
       estarem no mesmo galpão" e "pode deixar o wms lib multiempresa" — a peça continua uma só; aqui só o interruptor.
       RELIGAR = apagar a linha de baixo (e devolver os atalhos da AMB em public/comum/nav.js: o teste
       scripts/teste-galpao-wms-desligado.js aponta) */
    galpao: false,
    madrugada: '45 3 * * *',   /* 17/11: o horário da madrugada que o arquivo dela sempre agendou */
    /* 25/12: a loja da Shopee dela tem o SEGURO DE ENVIO do vendedor (R$ 0,49 por pedido, lib/tarifa-canal-regra). Medido nas vendas de um item desde
       01/10: com ele 631 de 754 batem ao centavo; sem ele, 6. Girassol e GOOD batem SEM */
    seguroShopee: true,
    fotosIa: { pasta: 'amb-drive-imagens', sessao: 'ambimg_token' },   /* 28/12: a tela Criar fotos dela (🖼️ Fotos IA na barra) */
    magaluPct: 14.8,   /* 25/12: medido — o percentual que mais se repete nas vendas dela (59 de 175 ao centavo; as outras pagaram menos, com desconto no preço). A tela do portal dela não foi vista */
    /* 25/10: o importador do ML (o conserto do canário recoloca no Bling a venda que não chegou) — peça única */
    importarPedido: 'ambtotal/importarPedido',
    /* 15/11: o PORTÃO DE SESSÃO — as públicas além das comuns, exatamente as que o arquivo da AMB listava: as de auth
       própria (/historico, /ml-billing-*, /ml-fatura-*), /duplicatas e as duas da Shopee que só a AMB tem */
    portao: { publicasExtras: ['/duplicatas', '/historico', '/ml-billing-outros', '/ml-billing-resumo', '/ml-fatura-auditoria', '/ml-fatura-cartao', '/shopee-devolucao', '/shopee-semear'] },
    /* 24/10: a AMB COMEÇOU A VENDER em 09/04/2026 (o dono) — antes disso não há venda a buscar; a saúde dos dados
       (/embarque/dados) e o plano do ano contam o "começo" daqui, não de 1º de janeiro */
    inicioVendas: '2026-04-09',
    vendasDia: {
      shopeeUrl:  { envs: ['AMBBKP_SHOPEE_SYNC_URL'] },   /* a AMB nunca caiu na SHOPEE_SYNC_URL aqui */
    },
    /* 15/11 (cabeça comum do routes): o /descobrir-ids — o que o arquivo da AMB declarava (padrões do base.js dela) */
    descobrirIds: { rotulo: 'AMB',
      envNomes: { atendido: 'AMBBKP_SIT_ATENDIDO', despachados: 'AMBBKP_SIT_DESPACHADOS', verificado: 'AMBBKP_SIT_VERIFICADO', aguardando: 'AMB_SITUACAO_AGUARDANDO', meLojaIds: 'AMB_ME_LOJA_IDS' },
      padroesEnv: { AMBBKP_SIT_ATENDIDO: '9', AMBBKP_SIT_DESPACHADOS: '745123', AMBBKP_SIT_VERIFICADO: '24', AMB_SITUACAO_AGUARDANDO: '745122' } },
  },
  good: {
    tag: 'GOODBKP', modulo: 'good-checkout-offline', mlTokenManager: 'good/mlTokenManager',
    magaluPct: 14.8,   /* 25/12: medido — o que mais se repete nas vendas dela (16 de 27 ao centavo; as outras pagaram menos, com desconto). A tela do portal dela não foi vista */
    nomeCurto: 'GOOD',   /* 17/11: o nome nas páginas de admin — o que o arquivo dela escrevia */
    fotosIa: { pasta: 'good-drive-imagens', sessao: 'goodimg_token' },   /* 28/12: a tela Criar fotos dela (🖼️ Fotos IA na barra) */
    galpaoVizinha: 'girassol',   /* 02/12: a vizinha no galpão (o par da ficha da Girassol) */
    dre: false,   /* 23/12: sem DRE (o dono: só Girassol e AMBTotal — a GOOD é incorporada pela Girassol em 01/01/2027). Religar = apagar esta linha */
    nomeEmpresa: 'GOOD Import',   /* 17/11 (passo 23): o nome de exibição que o arquivo dela dava à fábrica (Codex #573: era o da AMB) — o contrato diz "GOOD Import (GIMPO)" */
    madrugada: '0 4 * * *',   /* 17/11: o horário da madrugada que o arquivo dela sempre agendou */
    /* 25/10: o importador do ML (o conserto do canário recoloca no Bling a venda que não chegou) — peça única */
    importarPedido: 'good/importarPedido',
    /* 15/11: o PORTÃO DE SESSÃO — as públicas além das comuns, exatamente as que o arquivo da GOOD listava (as rotas
       validam a chave de admin por conta; /dashboard-antigo já não existe — ficou na lista como estava, só caminho) */
    portao: { publicasExtras: ['/backfill-status', '/backfill-vendas', '/custos-manuais', '/dashboard-antigo', '/duplicatas', '/js/projecao-mes.js', '/shopee-sessao-cookies',
      /* 22/08: as rotas de custo/de-para da GOOD respondem 404 por conta própria sem a chave (Codex #894: faltavam aqui) */
      '/custo-historico', '/sku-depara-manual', '/sku-depara', '/shopee-devolucao', '/shopee-semear'] },   /* 16/11: + as duas da sessão da Shopee (peça das três) */
    /* 22/10: a GOOD também vendeu pela OLIST (o dono) — mesmo acordo da Girassol; o pedido é reconhecido pelo nº na
       loja começando com "ORD" (a loja da Olist no Bling da GOOD não é a da Girassol) */
    olist: { taxaPct: 22, freteReais: 12, lojaBling: null },
    /* 15/11 (cabeça comum do routes): o /descobrir-ids — o que o arquivo da GOOD declarava (padrões do base.js dela) */
    descobrirIds: { rotulo: 'GOOD',
      envNomes: { atendido: 'GOODBKP_SIT_ATENDIDO', despachados: 'GOODBKP_SIT_DESPACHADOS', verificado: 'GOODBKP_SIT_VERIFICADO', aguardando: 'GOOD_SITUACAO_AGUARDANDO', meLojaIds: 'GOOD_ME_LOJA_IDS' },
      padroesEnv: { GOODBKP_SIT_ATENDIDO: '9', GOODBKP_SIT_DESPACHADOS: '0', GOODBKP_SIT_VERIFICADO: '24', GOOD_SITUACAO_AGUARDANDO: '745122' } },
  },
};

function _registro() { return require('../empresas/registro').carregar({ servico: 'mover-pedidos' }); }

function _mlTokenManagerDe(id, caminho) {
  const montada = require('../fiscal/montar-empresa').pecasDaEmpresa(id);
  if (montada && montada.mlTokenManager) return montada.mlTokenManager;
  return require(require('path').join(__dirname, '..', '..', caminho));
}

/* devolve a configuração do checkout da empresa (aceita alias: amb → ambtotal) */
function configCheckout(empresa, opts) {
  const reg = (opts && opts.registro) || _registro();   /* opts.registro: só pros testes simularem uma empresa nova */
  const id = String(reg.normalizar(String(empresa || '').trim().toLowerCase()) || '').toLowerCase();
  const e = reg.obter(id);
  if (!e) throw new Error('lib/checkout/config-empresa: empresa desconhecida no contrato: ' + empresa);
  const h = HISTORICO[id] || {};
  const base = String(e.prefixoEnv || (id.toUpperCase() + '_')).replace(/_+$/, '');
  const pref = (base || id.toUpperCase()) + 'BKP_';                 /* GOOD_ → GOODBKP_ · AMB_ → AMBBKP_ */
  const loja = h.loja || id;                                         /* a loja nos serviços (Shopee multi-loja, Magalu, TikTok) */
  /* ⚠️ duas famílias de env, de propósito:
     · DA EMPRESA (qual loja, qual empresa na Magalu): SÓ o nome com prefixo, depois o padrão. O nome SEM prefixo é da
       Girassol (ela nasceu sem prefixo) — cair nele faria a AMB/GOOD/empresa nova usar a loja da Girassol;
     · COMPARTILHADA (o serviço da Shopee é um só, multi-loja: URL e chave): com prefixo, depois sem prefixo, depois o padrão. */
  const daEmpresa = (nome, padrao) => ({ envs: [pref + nome], padrao });
  const compartilhada = (nome, padrao) => ({ envs: [pref + nome, nome], padrao });
  const vd = {
    magEmpresa: daEmpresa('MAGALU_EMPRESA', loja),
    shopeeUrl:  compartilhada('SHOPEE_SYNC_URL', URL_SHOPEE_PADRAO),
    shopeeKey:  compartilhada('SHOPEE_SYNC_KEY', ''),
    shopeeLoja: daEmpresa('SHOPEE_SYNC_LOJA', loja),
  };
  for (const [k, v] of Object.entries(h.vendasDia || {})) vd[k] = Object.assign({}, vd[k], v);   /* exceção troca só as envs */
  /* 19/10: a varredura de cancelados pergunta à Shopee o que ela cancelou — mesma convenção, exceções próprias */
  const cc = {
    shopeeUrl:  compartilhada('SHOPEE_SYNC_URL', URL_SHOPEE_PADRAO),
    shopeeKey:  compartilhada('SHOPEE_SYNC_KEY', ''),
    shopeeLoja: daEmpresa('SHOPEE_SYNC_LOJA', loja),
  };
  for (const [k, v] of Object.entries(h.cancelados || {})) cc[k] = Object.assign({}, cc[k], v);
  /* 16/11 (montarCheckout, passo 8): a FASE DIRETA da venda do dia (lib/checkout/fase-direta) — o serviço da Shopee com a
     mesma convenção dos cancelados (era escrita à mão em cada arquivo; a Girassol com a exceção histórica GBO_) */
  const fd = {
    shopeeUrl:  compartilhada('SHOPEE_SYNC_URL', URL_SHOPEE_PADRAO),
    shopeeKey:  compartilhada('SHOPEE_SYNC_KEY', ''),
    shopeeLoja: daEmpresa('SHOPEE_SYNC_LOJA', loja),
  };
  for (const [k, v] of Object.entries(h.faseDireta || {})) fd[k] = Object.assign({}, fd[k], v);
  /* 21/10: o CANÁRIO (marketplace × Bling) pergunta à Shopee quais pedidos ela tem — a chave pela convenção (a da
     empresa, senão a compartilhada); a Girassol tem a exceção histórica (só a sem prefixo) */
  const can = { shopeeKey: compartilhada('SHOPEE_SYNC_KEY', '') };
  for (const [k, v] of Object.entries(h.canario || {})) can[k] = Object.assign({}, can[k], v);
  /* a regra é lida NA HORA (env muda no Render ⇒ reinício; testes trocam process.env) */
  const ler = (regra) => { for (const n of regra.envs || []) { const v = process.env[n]; if (v) return v; } return regra.padrao; };
  return {
    id, loja, prefixoEnv: pref,
    tag: h.tag || (base + 'BKP'),
    modulo: h.modulo || (loja + '-checkout-offline'),
    mlTokenManager: h.mlTokenManager || (id + '/mlTokenManager'),   /* relativo à raiz do repo */
    /* 18/12/2026 (Codex A331): QUEM CARREGA o gerenciador do token do ML da empresa — as peças chamam isto em vez de dar
       require no caminho acima. A empresa montada pelo contrato (lib/fiscal/montar-empresa) não tem pasta: o gerenciador
       dela é a instância que o fiscal criou, e tem que ser A MESMA (o refresh do ML é de uso único — dois gerenciadores no
       mesmo token derrubam um ao outro). As três de pasta seguem no require do caminho, exatamente como antes. */
    carregarMlTokenManager: () => _mlTokenManagerDe(id, h.mlTokenManager || (id + '/mlTokenManager')),
    tiktokConta: h.tiktokConta || loja,
    /* 17/11: o nome curto da empresa nas páginas de admin (o título do lote de etiquetas). Empresa nova: o nome do contrato */
    nomeCurto: h.nomeCurto || e.nome || id,
    /* 17/11 (montarCheckout, passo 23): o nome de exibição da empresa (o título da tela de custo manual, os avisos do ML, o
       "backfill iniciado (só …)") — o que cada arquivo dava à fábrica do painel. Empresa nova: o nome do contrato */
    nomeEmpresa: h.nomeEmpresa || e.nome || id,
    vendasDia: vd,
    cancelados: cc,
    faseDireta: fd,
    canario: can,
    /* módulo que reimporta a venda do ML que não chegou ao Bling (relativo à raiz do repo); null = esta empresa ainda
       não tem — o conserto do canário só avisa */
    importarPedido: h.importarPedido || null,
    /* 22/10: OLIST — só quem vendeu por ela (Girassol e GOOD). A AMB e empresa nova: null (a Olist encerrou) — sem isso,
       um pedido de outro canal com nº começando em "ORD" levaria 22% e R$ 12 inventados */
    olist: h.olist || null,
    /* 17/11: o horário da madrugada da empresa (cron) — quem agenda (o `crons.noturna` do arquivo dela) e quem mostra (o
       status da madrugada) leem daqui, então os dois não divergem */
    madrugada: h.madrugada || MADRUGADA_PADRAO,
    /* 24/10: a data em que a empresa começou a vender (null = antes do ano corrente / desde sempre) */
    inicioVendas: h.inicioVendas || null,
    /* 01/12: a empresa usa o WMS do galpão (endereços, localização, aprovar contagem)? A convenção é SIM (empresa nova
       entra no galpão do grupo); só quem declara `galpao: false` fica sem — as rotas dela respondem "desligado" e os
       atalhos somem (lib/checkout/rotas-operacao, o painel e a barra) */
    galpao: h.galpao !== false,
    /* 02/12: a empresa que divide o galpão com esta (o id dela) — null = o WMS desta empresa só enxerga o que é dela.
       Empresa nova: null (só entra em par quem a ficha declara) */
    galpaoVizinha: h.galpaoVizinha || null,
    /* 26/12: a empresa bipa a SAÍDA no app de Expedição? Só quem declara (hoje a Girassol). Serve pra tela do admin dizer quando falta a variável no
       Render em vez de ficar calada; quem pergunta é lib/checkout/expedicao-consulta, pelas envs EXPEDICAO_URL_/EXPEDICAO_KEY_<EMPRESA> */
    expedicao: h.expedicao === true,
    /* 23/12: a empresa tem DRE (docs/NORTE-DRE.md)? A convenção é SIM; quem declara `dre: false` fica sem — as rotas dele
       respondem 404 (lib/checkout/rotas-dre) */
    dre: h.dre !== false,
    /* 28/12: o módulo de imagens da empresa (a tela Criar fotos): { pasta, sessao } — null = ainda não tem, e o 🖼️ Fotos IA não aparece */
    fotosIa: h.fotosIa || null,
    /* 25/12: o seguro de envio do vendedor da Shopee entra na conta da margem? Só na loja que tem. Empresa nova: não, até medir nas vendas dela */
    seguroShopee: h.seguroShopee === true,
    /* 25/12: o percentual do contrato no Magalu (Portal → Financeiro → Condições comerciais; docs/MAGALU-COBRANCAS.md). Empresa nova: null — a
       calculadora mede nas vendas dela ou diz que falta */
    magaluPct: h.magaluPct > 0 ? h.magaluPct : null,
    /* 25/12: o Amazon Vantagens da loja, em % (2.5 · 1.5 · 0 fora do programa). null = ninguém disse: a calculadora conta os 2,5% que a Amazon liga sozinha
       em produto de R$ 40 a R$ 10.000, e avisa (lib/amazon-cobrancas) */
    amazonVantagens: typeof h.amazonVantagens === 'number' ? h.amazonVantagens : null,
    /* 15/11: rotas públicas do portão de sessão ALÉM das comuns (lib/checkout/portao-sessao). Empresa nova: nenhuma —
       só as comuns; as três antigas declaram o que o arquivo delas listava */
    portao: { publicasExtras: (h.portao && Array.isArray(h.portao.publicasExtras)) ? h.portao.publicasExtras.slice() : [] },
    /* 15/11: o /descobrir-ids (lib/checkout/descobrir-ids, ligado pela cabeça comum do routes). Empresa nova: a convenção
       (envs <PREFIXO>BKP_SIT_* e <PREFIXO>_SITUACAO_AGUARDANDO / <PREFIXO>_ME_LOJA_IDS) e NENHUM padrão de código — sem a
       env, a conferência tem que dizer "falta", nunca "o padrão já é este" (Codex 16/09). As três antigas declaram o que o
       arquivo delas tinha. */
    descobrirIds: h.descobrirIds ? { rotulo: h.descobrirIds.rotulo, envNomes: Object.assign({}, h.descobrirIds.envNomes), padroesEnv: Object.assign({}, h.descobrirIds.padroesEnv || {}), padroesExtras: Object.assign({}, h.descobrirIds.padroesExtras || {}) }
      : { rotulo: (base || id).toUpperCase(),
          envNomes: { atendido: pref + 'SIT_ATENDIDO', despachados: pref + 'SIT_DESPACHADOS', verificado: pref + 'SIT_VERIFICADO', aguardando: base + '_SITUACAO_AGUARDANDO', meLojaIds: base + '_ME_LOJA_IDS' },
          padroesEnv: {}, padroesExtras: {} },
    ler,
  };
}

/* 17/11 (norte C, montarCheckout passo 20): o PREFIXO das rotas da empresa ('/' + módulo) — um lugar só pras peças de rota
   que recebiam o prefixo escrito à mão no arquivo de cada empresa */
function prefixoDe(empresa) { return '/' + configCheckout(empresa).modulo; }

module.exports = { configCheckout, prefixoDe, URL_SHOPEE_PADRAO, MADRUGADA_PADRAO, HISTORICO };
