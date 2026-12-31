'use strict';
/* 26/12/2026 — A AUTORIZAÇÃO SÓ VALE CONFIRMADA PELO ADMIN (o dono: "se alguém consegue atacar de fora e invadir"). As voltas do OAuth (Bling, Mercado Livre,
   Magalu, TikTok) são públicas: quem chega é o navegador vindo do marketplace. Nenhuma conferia QUEM autorizou, e o código que chegasse virava o login da
   empresa. Agora a volta com código mostra uma página, e o login só troca quando o admin confirma:
     · com a chave de admin, na 1ª vez naquele navegador; daí o navegador fica lembrado 90 dias (cookie assinado) e é só tocar em Confirmar;
     · o tocar é sempre preciso: um link mandado pra ele não troca nada sozinho.
   31/12: a tela diz QUAL é a chave e onde ela fica (o dono, autorizando o Mercado Livre da GOOD: "qual chave de admin q é? não diz").
   Fica no servidor, na frente de TODAS as voltas (as de hoje e as que nascerem): nenhum módulo precisa lembrar. O link de convite do Bling segue o mesmo. */
const crypto = require('crypto');
const { criar: criarFreio, ipDe, textoEspera } = require('../checkout/login-tentativas');

const RE_VOLTA = /\/callback(-[a-z0-9]+)?$/i;
const COOKIE = 'conf_autorizacao', DIAS = 90, PASSE_MS = 2 * 60 * 1000, MAX_CORPO = 16 * 1024;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/* tempo constante, qualquer tamanho */
const igual = (a, b) => { const h = (x) => crypto.createHash('sha256').update(String(x)).digest(); return crypto.timingSafeEqual(h(a), h(b)); };

function lerFormulario(req) {
  return new Promise((ok) => {
    const p = []; let n = 0, fim = false; const acabou = (v) => { if (!fim) { fim = true; ok(v); } };
    req.on('data', (c) => { n += c.length; if (n > MAX_CORPO) { acabou(null); req.destroy(); } else p.push(Buffer.from(c)); });
    req.on('end', () => acabou(new URLSearchParams(Buffer.concat(p).toString('utf8')))); req.on('error', () => acabou(null)); req.on('close', () => acabou(null));
  });
}

/* o = { chave: () => a chave de admin, agora?, freio? } */
function criar(o) {
  const agora = (o && o.agora) || (() => Date.now());
  const freio = (o && o.freio) || criarFreio({ agora, porNome: 100 });
  const passes = new Map();   /* passe → { alvo, ate }: vale uma vez, pro mesmo endereço */
  const assinar = (ate) => crypto.createHmac('sha256', String(o.chave())).update('autorizacao|' + ate).digest('hex');
  function lembrado(req) {
    const m = new RegExp('(?:^|;\\s*)' + COOKIE + '=(\\d+)\\.([0-9a-f]{64})(?:;|$)').exec(String((req.headers && req.headers.cookie) || ''));
    return !!m && Number(m[1]) > agora() && igual(m[2], assinar(m[1]));
  }
  function pagina(req, res, st, caminho, consulta, aviso) {
    const sabe = lembrado(req);
    res.writeHead(st, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'" });
    res.end('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Confirmar autorização</title>'
      + '<style>body{font-family:system-ui,sans-serif;max-width:460px;margin:32px auto;padding:0 16px;color:#111;background:#fff;line-height:1.4}h1{font-size:19px;margin:0 0 8px}input{font-size:16px;padding:8px;width:100%;box-sizing:border-box;margin:4px 0 10px}button{font-size:16px;padding:9px 16px;background:#15803d;color:#fff;border:0;border-radius:6px}.a{color:#b91c1c;font-weight:600}small,.d{color:#555}.d{font-size:14px;margin:0 0 12px}</style></head><body>'
      + '<h1>Confirmar a troca do login</h1><p>Uma conta acabou de ser autorizada em <b>' + esc(caminho) + '</b>. Confirme só se foi <b>você</b> que clicou em autorizar agora. Se não foi, feche esta página.</p>'
      + (aviso ? '<p class="a">' + esc(aviso) + '</p>' : '')
      + '<form method="post" action="' + esc(caminho) + '"><input type="hidden" name="q" value="' + esc(consulta) + '">'
      + (sabe ? '' : '<label>Chave de admin<input type="password" name="k" autocomplete="current-password" autofocus required></label><p class="d">É a <b>ADMIN_KEY</b> do Mover-Pedidos. No Render: serviço <b>' + esc(process.env.RENDER_SERVICE_NAME || 'mover-pedidos') + '</b> › <b>Environment</b>.</p>')
      + '<button>Confirmar</button></form><p><small>O código da autorização vence rápido (o do Bling, em 1 minuto). Se ele vencer, abra de novo o link de autorização'
      + (sabe ? '' : ': este navegador fica lembrado, e da próxima vez é só tocar em Confirmar') + '.</small></p></body></html>');
    return true;
  }
  /* → true quando já respondeu; false = pode seguir pra rota */
  return async function guardar(req, res, urlObj) {
    const caminho = urlObj.pathname;
    if (!RE_VOLTA.test(caminho)) return false;
    const temCodigo = (sp) => sp.has('code') || sp.has('auth_code');
    if (req.method === 'POST') {
      const f = await lerFormulario(req); if (!f) { if (!res.writableEnded && !res.destroyed) { res.writeHead(400); res.end('pedido inválido'); } return true; }
      const consulta = String(f.get('q') || ''), sp = new URLSearchParams(consulta); sp.delete('confirmado');
      if (!temCodigo(sp)) { res.writeHead(400); res.end('pedido inválido'); return true; }
      const chave = String(o.chave() || ''), cab = { 'Cache-Control': 'no-store' };
      if (!chave) return pagina(req, res, 503, caminho, consulta, 'A chave de admin não está configurada no servidor: nenhuma autorização é aceita.');
      if (!lembrado(req)) {
        const ip = ipDe(req), p = freio.pode('autorizacao', ip, 'admin');
        if (!p.ok) return pagina(req, res, 429, caminho, consulta, 'Muitas chaves erradas: ' + textoEspera(p.espera_s) + '.');
        if (!igual(String(f.get('k') || '').trim(), chave)) { freio.errou('autorizacao', ip, 'admin'); return pagina(req, res, 403, caminho, consulta, 'Chave de admin errada. Nada foi trocado.'); }
        freio.acertou('autorizacao', ip, 'admin');
        const ate = agora() + DIAS * 86400000, https = !!(req.socket && req.socket.encrypted) || /https/i.test(String(req.headers['x-forwarded-proto'] || ''));
        cab['Set-Cookie'] = COOKIE + '=' + ate + '.' + assinar(ate) + '; Path=/; HttpOnly; SameSite=Lax' + (https ? '; Secure' : '') + '; Max-Age=' + DIAS * 86400;
      }
      for (const [k, v] of passes) if (v.ate <= agora()) passes.delete(k);
      const passe = crypto.randomBytes(24).toString('hex'), alvo = caminho + '?' + sp.toString();
      passes.set(passe, { alvo, ate: agora() + PASSE_MS });
      cab.Location = alvo + '&confirmado=' + passe; res.writeHead(303, cab); res.end(); return true;
    }
    if (!temCodigo(urlObj.searchParams)) return false;   /* (a página de "feito", o erro que o marketplace devolveu: não trocam nada) */
    const sp = new URLSearchParams(urlObj.search), passe = sp.get('confirmado') || ''; sp.delete('confirmado');
    const reg = passes.get(passe); passes.delete(passe);
    if (reg && reg.ate > agora() && reg.alvo === caminho + '?' + sp.toString()) return false;
    return pagina(req, res, 200, caminho, sp.toString(), '');
  };
}

module.exports = { criar, RE_VOLTA };
