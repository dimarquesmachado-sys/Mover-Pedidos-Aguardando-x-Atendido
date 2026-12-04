'use strict';
/* ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
   O 📱 ESTOQUE (CELULAR) FOI DESLIGADO (04/12/2026) — peça única dos dois (estoque/ = GOOD, estoque-girassol/ = Girassol).

   O dono: "o botão 📱 Estoque (celular) ainda funciona pra efeitos desse nosso WMS agora? ou ele fica desatualizado? melhor
   descontinuar e tirar esse botão dos menus ali do checkout offline? e também inviabilizar o uso dele? pois ele serve pra
   informar localização de um produto lá dentro do Bling. Mas não diz a posição no porta palete, no prédio. então fica em
   contraste ao novo WMS".

   Ele gravava no campo LOCALIZAÇÃO do produto no Bling o texto que a pessoa digitava — o mesmo campo que o WMS grava a cada
   lançamento (contagem, mover, deletar) com as posições contadas ("A-02-01-01, J-06-02-02": lib/checkout/rotas-galpao-local ›
   escreverBling). Um sobrescrevia o outro, e o WMS não lê o campo de volta: o Bling ficava com o texto velho até o próximo
   lançamento daquele produto. Agora:
   - a tela (/estoque/celular, /estoque-girassol/celular — inclusive o atalho salvo no celular) diz que foi desligado e leva
     pro 📍 Mapeamento de Estoque da empresa;
   - o "salvar" recusa (410) ANTES de qualquer coisa: nada chega no Bling — nem pela tela velha que estava aberta, nem pela
     extensão que usava a mesma rota;
   - a BUSCA continua (só lê).
   A barra de cima (public/comum/nav.js) não tem mais o botão. */

const ERRO_SALVAR = 'o 📱 Estoque (celular) foi desligado: a localização agora é lançada no 📍 Mapeamento de Estoque (WMS) — nada foi gravado no Bling';

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

/* a página que fica no lugar da tela: `empresa` (o nome curto) e `wms` (o caminho do Mapeamento dela) */
function pagina(empresa, wms) {
  if (!/^\/[a-z0-9-]+\/localizacao(\?[a-z=]+)?$/.test(String(wms || ''))) throw new Error('estoque-celular-descontinuado: caminho do WMS inválido');
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>Estoque (celular) desligado · ' + esc(empresa) + '</title><style>' +
    "*{box-sizing:border-box}body{margin:0;min-height:100vh;display:flex;align-items:flex-start;justify-content:center;background:#0b1020;color:#e8ecf5;font:16px/1.5 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:48px 16px}" +
    '.caixa{width:100%;max-width:420px;background:#141b2e;border:1px solid #273149;border-radius:14px;padding:22px 20px}' +
    '.emp{font-size:13px;font-weight:700;color:#8d9ab8;text-transform:uppercase;letter-spacing:.04em}h1{margin:2px 0 10px;font-size:21px;line-height:1.3}' +
    'p{margin:0 0 16px;color:#c9d2e6}a.ir{display:block;text-align:center;padding:13px;border-radius:10px;background:#f2b33d;color:#1b1404;font-weight:800;text-decoration:none}' +
    '</style></head><body><main class="caixa"><div class="emp">' + esc(empresa) + '</div><h1>📱 O Estoque (celular) foi desligado</h1>' +
    '<p>A localização dos produtos agora é lançada no <b>📍 Mapeamento de Estoque</b>: lá você bipa a posição do prédio e conta o que está nela — e o Bling recebe a posição sozinho.</p>' +
    '<a class="ir" href="' + esc(wms) + '">📍 Abrir o Mapeamento de Estoque</a></main></body></html>';
}

/* a resposta da tela (410: o endereço existiu e não serve mais) */
function responderPagina(res, empresa, wms) {
  res.writeHead(410, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(pagina(empresa, wms));
}
/* a resposta do salvar — com os dois formatos que a tela velha e a extensão leem (erro / mensagem) */
function recusarSalvar(res) {
  res.writeHead(410, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify({ ok: false, sucesso: false, descontinuado: true, erro: ERRO_SALVAR, mensagem: ERRO_SALVAR }));
}

module.exports = { pagina, responderPagina, recusarSalvar, ERRO_SALVAR };
