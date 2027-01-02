'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   PAINEL DO GALPÃO — PEÇA ÚNICA (27/10/2026). Eram três cópias de ~2.300 linhas (girassol-backup-offline/painel.html,
   amb-checkout-offline/painel.html, good-checkout-offline/painel.html), ~96% iguais. O modelo
   (lib/checkout/painel/painel-galpao.html) tem tudo; o que é de cada empresa vem do painel-marca.js dela:
     FAVICON (a linha do ícone), LOGO (o data URL do logo), TITULO (<title>), TITULO_H1 (o título da barra),
     PREFIXO (das rotas), EMPRESA (a chave: frágil, Magalu), TAG (o prefixo das variáveis, só em comentário).
   renderizar(marca, opc) — troca os {{…}}; recusa marca incompleta (melhor erro na subida que painel com {{…}} na tela).
   01/12 — opc.galpao === false (a empresa com o WMS do galpão desligado em lib/checkout/config-empresa — hoje a AMB,
   cujo estoque não fica neste galpão): o botão 🏭 Gestão de Estoque (WMS), que no modelo fica entre os marcadores
   <!--GALPAO-INI--> e <!--GALPAO-FIM-->, não entram. Ligado (o padrão), o painel sai byte a byte como sempre saiu.
   ───────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const CAMPOS = ['FAVICON', 'LOGO', 'TITULO', 'TITULO_H1', 'PREFIXO', 'EMPRESA', 'TAG'];
/* opcionais (vazios quando a empresa não tem): BOTOES_EXTRA — botões de admin só dela (a GOOD: 📎 etiquetas em massa,
   que só ela tem no servidor) */
const OPCIONAIS = ['BOTOES_EXTRA'];
/* com padrão: EMPRESA_FRAGIL — a chave da empresa no /fragil/ (Codex #758: lá a AMB é `ambtotal`, não `amb`; a Magalu
   usa `amb`). Sem ela, vale a EMPRESA. */
const COM_PADRAO = { EMPRESA_FRAGIL: (m) => m.EMPRESA, UI_BUILD: () => require('../versao-checkout').painel() };   /* (11/12/2026: a versão do painel é automática — a marca das telas dele) */
/* 02/12 — o mapeamento usa a mesma configuração QZ e a mesma etiqueta do checkout. */
const qzSetup = fs.readFileSync(path.join(__dirname, 'qz-conexao-painel.js'), 'utf8');
const etiquetaProduto = fs.readFileSync(path.join(__dirname, 'etiqueta-produto.js'), 'utf8');
function incluirImpressao(html) {
  return html.replace('/*{{QZ_SETUP}}*/\n', () => qzSetup)
    .replace('/*{{ETIQUETA_PRODUTO}}*/\n', () => etiquetaProduto);
}
/* 02/12 — o painel se atualiza sozinho (a conferência da impressão digital): num arquivo à parte pro modelo não passar do teto
   de ~3.000 linhas; entra no lugar do marcador, uma vez, ANTES da impressão digital (que cobre ele também) */
const painelAtualiza = fs.readFileSync(path.join(__dirname, 'painel-atualiza-sozinho.js'), 'utf8');
if (/<\/script/i.test(painelAtualiza)) throw new Error('painel-galpao: painel-atualiza-sozinho.js fecharia o <script> do painel');
/* 06/12 — a 📋 Lista de Separação, com o WMS ligado, só consulta com as posições do WMS: idem, noutro arquivo e noutro marcador
   (logo depois do PAINEL_ATUALIZA, antes do carregarLista) */
/* 07/12 — e a trava do WMS no checkout (o pedido só finaliza separado pelas listas): logo depois, no mesmo marcador */
/* 07/12 — e o EAN trocado no Bling depois que o pedido foi baixado (o onScan pergunta o de agora): idem, no mesmo marcador */
const painelSepWms = fs.readFileSync(path.join(__dirname, 'painel-separacao-wms.js'), 'utf8') + fs.readFileSync(path.join(__dirname, 'painel-trava-separacao.js'), 'utf8') +
  fs.readFileSync(path.join(__dirname, 'painel-ean-bling.js'), 'utf8') +
  fs.readFileSync(path.join(__dirname, 'painel-carrinho-caixa.js'), 'utf8') +   /* (08/12, passo 7d: a caixa do 🛒 carrinho do pedido) */
  fs.readFileSync(path.join(__dirname, 'painel-medir-produto.js'), 'utf8') +   /* (24/12: o 📏 do produto que não coube no carrinho) */
  fs.readFileSync(path.join(__dirname, 'painel-cancelar-nf.js'), 'utf8') +   /* (11/12: o 🚫 Cancelar NF pela Toolbox dos avisos de venda cancelada — o modelo no teto de linhas) */
  fs.readFileSync(path.join(__dirname, 'painel-tarefas.js'), 'utf8') +   /* (11/12: as 📋 tarefas do estoquista — passo 8 do WMS) */
  fs.readFileSync(path.join(__dirname, 'painel-pedido-da-tela.js'), 'utf8') +   /* (15/12, K1: abrir/imprimir/finalizar só o pedido da tela) */
  fs.readFileSync(path.join(__dirname, 'painel-sem-nf.js'), 'utf8') +   /* (24/12: o pedido sem nota fora da fila) */
  fs.readFileSync(path.join(__dirname, 'painel-regime-nf.js'), 'utf8') +   /* (01/01/2027: a nota que saiu no regime errado) */
  fs.readFileSync(path.join(__dirname, 'painel-volumes.js'), 'utf8') +   /* (21/12: o bipe do produto em mais de um volume — docs/PRODUTO-VOLUMES.md) */
  fs.readFileSync(path.join(__dirname, 'painel-saida-expedicao.js'), 'utf8') +   /* (26/12: a saída foi bipada na Expedição? só admin — a mesma peça do dashboard) */
  fs.readFileSync(path.join(__dirname, 'painel-shopee-envio.js'), 'utf8') +   /* (28/12: o envio da Shopee travou? só admin — idem) */
  fs.readFileSync(path.join(__dirname, 'painel-codigo-coleta.js'), 'utf8') +   /* (27/12: o código da coleta do ML de hoje no canto de cima) */
  fs.readFileSync(path.join(__dirname, 'painel-conector-claude.js'), 'utf8');   /* (23/12: o botão 🔌 ON/OFF do conector do Claude, só admin) */
if (/<\/script/i.test(painelSepWms)) throw new Error('painel-galpao: painel-separacao-wms.js, painel-trava-separacao.js, painel-ean-bling.js, painel-carrinho-caixa.js, painel-medir-produto.js, painel-cancelar-nf.js, painel-tarefas.js, painel-pedido-da-tela.js, painel-volumes.js, painel-saida-expedicao.js ou painel-conector-claude.js fecharia o <script> do painel');
let _modelo = null;
function modelo() {
  if (_modelo == null) {
    const h = fs.readFileSync(path.join(__dirname, 'painel-galpao.html'), 'utf8');
    if (h.split('/*{{PAINEL_ATUALIZA}}*/').length !== 2) throw new Error('painel-galpao: o modelo não tem (uma vez) o marcador {{PAINEL_ATUALIZA}}');
    if (h.split('/*{{PAINEL_SEPARACAO_WMS}}*/').length !== 2) throw new Error('painel-galpao: o modelo não tem (uma vez) o marcador {{PAINEL_SEPARACAO_WMS}}');
    _modelo = h.replace(/\/\*\{\{PAINEL_ATUALIZA\}\}\*\/[^\n]*\n/, () => painelAtualiza).replace(/\/\*\{\{PAINEL_SEPARACAO_WMS\}\}\*\/[^\n]*\n/, () => painelSepWms);
  }
  return _modelo;
}

/* o trecho do WMS no modelo: as linhas dos marcadores saem sempre; o miolo, só com o galpão ligado */
const RE_GALPAO = /^[ \t]*<!--GALPAO-INI-->\n([\s\S]*?)^[ \t]*<!--GALPAO-FIM-->\n/m;
function renderizar(marca, opc) {
  const m = marca || {};
  const faltam = CAMPOS.filter((k) => typeof m[k] !== 'string' || !m[k]);
  if (faltam.length) throw new Error('painel-galpao: a marca da empresa não tem ' + faltam.join(', '));
  let html = incluirImpressao(modelo());
  if (!RE_GALPAO.test(html) || html.split('<!--GALPAO-').length !== 3) throw new Error('painel-galpao: o modelo não tem (uma vez) o trecho do galpão entre <!--GALPAO-INI--> e <!--GALPAO-FIM-->');
  html = html.replace(RE_GALPAO, opc && opc.galpao === false ? '' : '$1');
  /* 04/12 — o painel sabe se o WMS está ligado: ligado, a localização é do 📍 Mapeamento (o painel não pede nem edita) */
  if (html.split('/*{{WMS_LIGADO}}*/false').length !== 2) throw new Error('painel-galpao: o modelo não tem (uma vez) o marcador {{WMS_LIGADO}}');
  html = html.split('/*{{WMS_LIGADO}}*/false').join(opc && opc.galpao === false ? 'false' : 'true');
  for (const k of CAMPOS) html = html.split('{{' + k + '}}').join(m[k]);
  for (const k of OPCIONAIS) html = html.split('{{' + k + '}}').join(typeof m[k] === 'string' ? m[k] : '');
  for (const k of Object.keys(COM_PADRAO)) html = html.split('{{' + k + '}}').join((typeof m[k] === 'string' && m[k]) ? m[k] : COM_PADRAO[k](m));
  html = require('../../versao-arquivo').aplicar(html);   /* (11/12/2026: o ?v= da barra comum — a marca do nav.js, automática) */
  if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error('painel-galpao: sobrou marcador sem valor: ' + html.match(/\{\{[A-Z_]+\}\}/)[0]);
  /* 02/12 — a IMPRESSÃO DIGITAL do painel montado (o modelo, a marca e o liga/desliga do galpão): qualquer mudança no que a
     página tem dá outra. A página guarda a dela (PAINEL_VERSAO) e a /lista diz a de agora — diferente = saiu versão nova e
     a página se recarrega sozinha (o dono: o estoquista ficou com os botões de antes porque a aba nunca recarregou) */
  if (html.split(TOKEN_VERSAO).length !== 2) throw new Error('painel-galpao: o modelo não tem (uma vez) a marca ' + TOKEN_VERSAO);
  return html.replace(TOKEN_VERSAO, crypto.createHash('sha1').update(html).digest('hex').slice(0, 12));
}
const TOKEN_VERSAO = '__PAINEL_VERSAO__';
/* a impressão digital de um painel montado (null se não tiver) */
function versaoDoPainel(html) { const m = /const PAINEL_VERSAO = '([0-9a-f]{12})';/.exec(String(html || '')); return m ? m[1] : null; }

/* o painel da empresa, montado UMA vez por processo (a marca não muda sem deploy) */
const _cache = new Map();
function painelDaEmpresa(marca, opc) {
  const k = (marca && marca.PREFIXO) + (opc && opc.galpao === false ? '|sem-galpao' : '');
  if (!_cache.has(k)) _cache.set(k, renderizar(marca, opc));
  return _cache.get(k);
}

module.exports = { renderizar, painelDaEmpresa, versaoDoPainel, incluirImpressao, CAMPOS, OPCIONAIS };
