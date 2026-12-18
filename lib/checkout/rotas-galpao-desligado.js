'use strict';
/* ───────────────────────────────────────────────────────────────────────────────
   lib/checkout/rotas-galpao-desligado.js — O WMS DO GALPÃO DESLIGADO PRA UMA EMPRESA (01/12/2026)

   O dono: "o estoque da ambtotal hoje não fica na good ou girassol. Precisa inutilizar pra lá o wms por hora. Mas ano
   que vem a ideia é estarem no mesmo galpão" e "pode deixar o wms lib multiempresa".

   O WMS (🏷️ Endereços, 📍 Localização, ✅ Aprovar contagem) continua UMA peça só, das três e das futuras. A empresa cujo
   estoque não está no galpão declara `galpao: false` na ficha dela (lib/checkout/config-empresa) e, no lugar das três
   peças do WMS, a operação dela (lib/checkout/rotas-operacao) liga ESTA: os mesmos caminhos respondem "desligado" —
   nenhuma tela do galpão abre, nada é lido nem gravado (nem endereço, nem contagem, nem Bling).

     GET  <prefixo>/enderecos | /localizacao | /galpao-aprovar | /separar | /guardar | /localizacao-caixas | /localizacao-caixa-codigo | /galpao-configuracoes | /galpao-relatorios   → a página dizendo que está desligada (404)
     qualquer outra <prefixo>/enderecos-… | /localizacao-… | /galpao-aprovar-… | /separar-… | /guardar-… | /galpao-configuracoes-… | /galpao-relatorios-…  → { ok:false, desligado:true, erro } (404)
   Sem sessão: 401, como nas peças do WMS. O que não é do WMS (ex.: /salvar-localizacao, /contagem) não é com esta peça.

   Religar: tirar o `galpao: false` da empresa — a operação volta a ligar as três peças de sempre.
   ─────────────────────────────────────────────────────────────────────────────── */

/* os começos de caminho que são do WMS (a tela e as rotas dela, <tela>-…) */
const TELAS = ['/enderecos', '/localizacao', '/galpao-aprovar', '/separar', '/guardar', '/galpao-configuracoes', '/galpao-tarefas', '/galpao-relatorios', '/galpao-medidas'];   /* 05/12: a separação pela posição; 07/12: o 🚚 A guardar; 09/12: as ⚙️ Configurações; 11/12: as 📋 Tarefas do estoquista; 13/12: os 📊 Relatórios; 15/12: a 📏 Medidas do galpão */
/* as PÁGINAS (o GET que abre uma tela; o resto dos caminhos é rota que responde JSON) — 05/12: a 🗃️ Caixa master pendente
   mora num caminho /localizacao-… */
const PAGINAS = TELAS.filter((t) => t !== '/galpao-tarefas').concat(['/localizacao-caixas', '/localizacao-caixa-codigo']).concat(['/localizacao-repor']);   /* (18/12: e a ⬇️ Reposição) */   /* (11/12: as 📋 tarefas não são uma tela: o GET delas é JSON) */   /* (10/12, v144: e a 🔖 Caixas com código) */

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* a página (sem nada da empresa além do nome de exibição e do caminho do painel dela) */
function pagina(nome, prefixo) {
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Gestão de Estoque (WMS) desligada · ' + esc(nome) + '</title>' +
    '<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b1020;color:#e8ecf5;' +
    'font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:20px;box-sizing:border-box}' +
    '.cx{max-width:560px;background:#141b2e;border:1px solid #273149;border-radius:14px;padding:26px 24px}' +
    'h1{font-size:21px;margin:0 0 10px}p{margin:0 0 12px;color:#c9d2e6}small{color:#8d9ab8}' +
    'a{display:inline-block;margin-top:6px;padding:10px 16px;border-radius:9px;background:#f2b33d;color:#1a1406;font-weight:700;text-decoration:none}</style></head><body>' +
    '<div class="cx"><h1>🏭 A Gestão de Estoque (WMS) está desligada pra ' + esc(nome) + '</h1>' +
    '<p>O estoque da ' + esc(nome) + ' não fica neste galpão por enquanto — por isso o 📍 Mapeamento de Estoque, os 🏷️ Endereços e o ✅ Aprovar contagem não estão em uso pra ela.</p>' +
    '<p><small>Quando ela vier pro mesmo galpão, é só religar na configuração da empresa: as telas voltam iguais às das outras.</small></p>' +
    '<a href="' + esc(prefixo) + '/painel">← Voltar pro Checkout Offline</a></div></body></html>';
}

function criar(ctx) {
  for (const n of ['prefixo', 'json', 'validarSessao', 'nome']) {
    if (!ctx || ctx[n] === undefined) throw new Error('rotas-galpao-desligado: falta ' + n + ' no contexto');
  }
  const { prefixo, json, validarSessao, nome } = ctx;
  const html = pagina(nome, prefixo);

  return async function rotasGalpaoDesligado(req, res, urlObj, method) {
    const p = urlObj && urlObj.pathname;
    if (typeof p !== 'string') return false;
    const tela = TELAS.find((t) => p === prefixo + t || p.indexOf(prefixo + t + '-') === 0);
    if (!tela) return false;
    if (!validarSessao(req.headers && req.headers['cookie'])) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
    if (method === 'GET' && PAGINAS.some((t) => p === prefixo + t)) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(html);
      return true;
    }
    json(res, 404, { ok: false, desligado: true, erro: 'a Gestão de Estoque (WMS) está desligada pra ' + nome + ' — o estoque dela não fica neste galpão' });
    return true;
  };
}

module.exports = { criar, TELAS, PAGINAS };
