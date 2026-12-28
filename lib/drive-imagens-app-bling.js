'use strict';
/* lib/drive-imagens-app-bling.js — a empresa que tem um app do Bling só das imagens (a GOOD; a AMBTotal quando passar pro lib/drive-imagens-empresa): a página de autorizar, a
   volta do Bling, o token emprestado pro lib/drive-imagens-bling e a renovação de toda madrugada (sem uso, o refresh do Bling morre em ~30 dias e alguém teria que autorizar
   de novo). O refresh é de uso único: UMA renovação por vez, a da madrugada e a do 401 juntas — a conferência de SKUs pede cinco de cada vez, e cinco renovações com o mesmo
   refresh deixavam a empresa sem acesso. O tokenManager é o da pasta da empresa. */
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pagina = (titulo, corpo) => '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + titulo + '</title></head><body style="font-family:system-ui;max-width:600px;margin:40px auto;padding:20px">' + corpo + '</body></html>';

/** @param {{ pasta: string, prefixo: string, empresa: string, minuto: string, tokenManager: any }} o   `minuto`: o cron da renovação */
function criar({ pasta, prefixo, empresa, minuto, tokenManager: T }) {
  let renovando = null;
  const renovar = () => (renovando = renovando || T.refreshTokens().then((d) => d.access_token).finally(() => { renovando = null; }));
  const html = (res, st, b) => { res.writeHead(st, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(b); return true; };
  async function rota(r, urlObj, res) {
    if (r === '/setup') {
      const id = process.env[prefixo + '_BLING_CLIENT_ID']; if (!id) return html(res, 500, pagina('Erro', '<h1>Erro</h1><p>' + prefixo + '_BLING_CLIENT_ID não configurado no Render.</p>'));
      const url = 'https://www.bling.com.br/Api/v3/oauth/authorize?response_type=code&client_id=' + encodeURIComponent(id) + '&state=' + require('crypto').randomBytes(12).toString('hex') + '&redirect_uri=' + encodeURIComponent(T.getRedirectUri());
      return html(res, 200, pagina('Autorizar o Bling — ' + esc(empresa), '<h2>Autorizar o Bling — ' + esc(empresa) + ' (Imagens)</h2><p>Entre antes na conta <b>' + esc(empresa) + '</b> do Bling neste navegador. Depois clique no botão.</p><p><a href="' + esc(url)
        + '" style="display:inline-block;padding:12px 24px;background:#0d47a1;color:#fff;text-decoration:none;border-radius:6px;font-weight:600">Autorizar no Bling</a></p><p style="font-size:13px;color:#666">Endereço de volta: ' + esc(T.getRedirectUri()) + '</p>'));
    }
    if (r !== '/oauth/callback') return false;
    const code = urlObj.searchParams.get('code'); if (!code) return html(res, 400, pagina('Erro', '<h1>Erro</h1><p>O Bling voltou sem o código. Tente autorizar de novo.</p>'));
    try { await T.trocarCodePorTokens(code); return html(res, 200, pagina('Pronto', '<h2>✅ Bling autorizado</h2><p><a href="/' + pasta + '/">Abrir a tela de Imagens</a></p>')); }
    catch (e) { return html(res, 500, pagina('Erro', '<h1>Erro</h1><pre>' + esc(e.message) + '</pre>')); }
  }
  async function renovarTokenBling() {
    const st = T.getStatus();
    if (!st.configurado || !st.refresh_ok) { console.warn('[' + pasta + '] renovarTokenBling: ' + (st.configurado ? 'falta autorizar em /' + pasta + '/setup' : 'Bling não configurado') + ' — pulando'); return; }
    try { await renovar(); console.log('[' + pasta + '] renovarTokenBling: token renovado ✓'); } catch (e) { console.error('[' + pasta + '] renovarTokenBling: falha — ' + e.message); }
  }
  return { tokens: { lerTokens: T.lerTokens, garantirToken: T.garantirAccessToken, renovarToken: renovar }, rota, estado: T.getStatus, rotinas: { renovarTokenBling }, crons: { renovarTokenBling: minuto } };
}
module.exports = { criar };
