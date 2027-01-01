'use strict';
/* lib/drive-imagens-token-bling.js — o gerenciador de token do app do Bling só das imagens, com a empresa como parâmetro (01/01/2027).
   Nasceu com a Girassol: as fotos dela iam pelo app do Estoque ("LOCALIZAÇÃO ESTOQUE PRODUTOS"), que tem Produtos, Gerenciar Produtos e Salvar variações, e NÃO tem "Salvar imagens
   dos Produtos" — o Bling respondia 200 e não gravava foto nenhuma. O dono, com a lista de permissões na tela: "Pq vc nao usa o Diego API3 Imagens?" — um app próprio das imagens, como as outras duas já tinham.
   A GOOD e a AMBTotal seguem com o tokenManager da pasta delas (mesma conta, escrito antes desta peça). Empresa nova usa esta.
   No Render: <PREFIXO>_BLING_CLIENT_ID e <PREFIXO>_BLING_CLIENT_SECRET. O endereço de volta é fixo (getRedirectUri) e tem que ser igual ao "Link de redirecionamento" do app no Bling. */
const fs = require('fs'), path = require('path');
const OAUTH = 'https://api.bling.com.br/Api/v3/oauth/token', SITE = 'https://mover-pedidos-aguardando-x-atendido.onrender.com';

/** @param {{ pasta: string, prefixo: string, disco: string, prazoMs?: number }} o */
function criar({ pasta, prefixo, disco, prazoMs = 60 * 1000 }) {
  const env = (n) => String(process.env[prefixo + '_' + n] || '').trim(), arquivo = env('TOKEN_FILE') || path.join(disco, 'bling-tokens.json');
  const getRedirectUri = () => env('BLING_REDIRECT_URI') || SITE + '/' + pasta + '/oauth/callback';
  /* sem arquivo = ainda não autorizou; arquivo que não se lê também não derruba a tela: fica no log */
  function lerTokens() {
    try { return fs.existsSync(arquivo) ? JSON.parse(fs.readFileSync(arquivo, 'utf8')) || {} : {}; }
    catch (e) { console.error('[' + pasta + '] o arquivo do token do Bling não pôde ser lido: ' + e.message); return {}; }
  }
  /* o arquivo só nasce de uma autorização que deu certo: estragado, ainda quer dizer "já autorizou" */
  const jaAutorizou = () => fs.existsSync(arquivo);
  async function oauth(campos) {
    const id = env('BLING_CLIENT_ID'), seg = env('BLING_CLIENT_SECRET'); if (!id || !seg) throw new Error(prefixo + '_BLING_CLIENT_ID / ' + prefixo + '_BLING_CLIENT_SECRET não configurados no Render');
    /* o prazo vale até o fim da leitura do corpo: resposta pela metade não segura a renovação pra sempre (Codex #210) */
    const ac = new AbortController(), tt = setTimeout(() => ac.abort(), prazoMs); let r, txt;
    try {
      r = await require('node-fetch')(OAUTH, { method: 'POST', signal: ac.signal, body: new URLSearchParams(campos).toString(),
        headers: { Authorization: 'Basic ' + Buffer.from(id + ':' + seg).toString('base64'), Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded', 'enable-jwt': '1' } });
      txt = await r.text();
    } catch (e) { throw ac.signal.aborted ? new Error('o Bling não respondeu à autorização em ' + Math.round(prazoMs / 1000) + 's') : e; } finally { clearTimeout(tt); }
    let d = null; try { d = JSON.parse(txt); } catch { /* fica null: abaixo vira erro */ }
    if (!r.ok || !d || !d.access_token) throw new Error('o Bling recusou a autorização (' + r.status + '): ' + require('./http/sem-segredos').semSegredos(txt).slice(0, 300));
    return d;
  }
  /* sem os dois tokens a peça lança erro e o que estava no disco fica (26/11) */
  const guardar = (d, antigo) => { require('./token-satelite-salvar').salvarTokensSatelite(arquivo, d.access_token, d.refresh_token || antigo, pasta); return lerTokens(); };
  async function refreshTokens() {
    const antigo = lerTokens().refresh_token; if (!antigo) throw new Error('falta autorizar o Bling em /' + pasta + '/setup');
    return guardar(await oauth({ grant_type: 'refresh_token', refresh_token: antigo }), antigo);
  }
  const trocarCodePorTokens = async (code) => guardar(await oauth({ grant_type: 'authorization_code', code, redirect_uri: getRedirectUri() }));
  async function garantirAccessToken() { const t = lerTokens().access_token; if (!t) throw new Error('falta autorizar o Bling em /' + pasta + '/setup'); return t; }
  const getStatus = () => { const t = lerTokens(); return { configurado: !!(env('BLING_CLIENT_ID') && env('BLING_CLIENT_SECRET')), tokens_ok: !!t.access_token, refresh_ok: !!t.refresh_token, redirect_uri: getRedirectUri() }; };
  return { lerTokens, jaAutorizou, trocarCodePorTokens, refreshTokens, garantirAccessToken, getRedirectUri, getStatus };
}
module.exports = { criar };
