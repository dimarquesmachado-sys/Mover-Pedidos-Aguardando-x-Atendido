'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/bb-extratos.js — O CLIENTE DA API EXTRATOS DO BANCO DO BRASIL (30/12/2026 — docs/NORTE-FINANCAS.md, F2c)

   O dono, em 30/12: "me ensina a fazer a API do banco do brasil". Ele criou a aplicação no Portal Developers BB (só a API Extratos, v2) e trouxe a documentação dela. É SÓ LEITURA: um GET, e nada mais. A API não
   paga, não transfere e não emite boleto.

   · A CREDENCIAL MORA NO RENDER, por empresa: BB_APP_KEY_<LOJA>, BB_CLIENT_ID_<LOJA>, BB_CLIENT_SECRET_<LOJA>, BB_CERT_<LOJA> (o e-CNPJ A1: a chave trancada com a senha e a cadeia, em base64, que a página do
     certificado prepara) e BB_CERT_SENHA_<LOJA>. Nada dela sai em erro nem em log. A chave da aplicação vai no ENDEREÇO (o BB exige), então o endereço também nunca é escrito.
   · A conversa é mTLS: o banco só responde a quem apresenta o certificado. Ele vence todo ano: `validade` diz quando, e quem chama avisa antes.
   · Cada consulta é cobrada pelo banco: aqui não se pergunta nada sozinho, e quem chama não repete o que já guardou.

     credencial(loja, env?) → { appKey, id, segredo, pem, senha } | { falta: [nomes das variáveis] } | { erro }
     validade(pem) → { ate: 'AAAA-MM-DD', dias, dono } | null
     extrato({ cred, agencia, conta, de, ate, pedir?, espera? }) → { ok, lancamentos: [...como o BB manda], paginas } | { ok: false, erro, http, paginas (as que ele chegou a responder: zero é que nenhuma consulta foi feita) }       agencia/conta sem o dígito; de/ate 'AAAA-MM-DD', até 31 dias
          404 é "conta errada OU sem lançamento": { ok, vazio: true, lancamentos: [] }, e quem chama decide
   ═════════════════════════════════════════════════════════════════════ */
const https = require('https'), crypto = require('crypto');
const OAUTH = 'oauth.bb.com.br', API = 'extratos.mtls.api.bb.com.br', ESCOPO = 'extrato-info', POR_PAGINA = 120, MAX_PAGINAS = 100, MAX_DIAS = 31, PRAZO = 30000, TETO = 8 * 1048576, ESPERAS = [2000, 6000, 15000], DIA = 864e5;
const PARTES = [['appKey', 'BB_APP_KEY_'], ['id', 'BB_CLIENT_ID_'], ['segredo', 'BB_CLIENT_SECRET_'], ['pem', 'BB_CERT_'], ['senha', 'BB_CERT_SENHA_']], objeto = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

/* a senha abre a chave? É perguntando, e não pelo texto do erro: 1 vez em 300 a senha errada devolve outro código (ERR_OSSL_UNSUPPORTED, porque o que sai "decifrado" parece inteiro) */
const abreCom = (pem, senha) => { try { crypto.createPrivateKey({ key: pem, passphrase: senha }); return true; } catch (x) { return false; } };
function credencial(loja, env) {
  const L = String(loja || '').toUpperCase(), e = env || process.env, c = {}, falta = []; for (const [k, n] of PARTES) { const v = String(e[n + L] || ''); if (v.trim()) c[k] = k === 'senha' ? v : v.trim(); else falta.push(n + L); }
  if (falta.length) return { falta };
  const t = Buffer.from(c.pem, 'base64').toString('utf8'); if (!/-----BEGIN ENCRYPTED PRIVATE KEY-----/.test(t) || !/-----BEGIN CERTIFICATE-----/.test(t)) return { erro: 'o BB_CERT_' + L + ' não é o que a página do certificado prepara: copie de novo, inteiro' };
  /* a senha vale como está escrita: espaço também é senha (Codex #2552). Só se ela não abre é que se tenta sem o que sobrou nas pontas, de uma cópia */
  const abre = (s) => abreCom(t, s); if (!abre(c.senha)) { if (!abre(c.senha.trim())) return { erro: 'a senha do certificado (BB_CERT_SENHA_' + L + ') não abre o BB_CERT_' + L }; c.senha = c.senha.trim(); }
  c.pem = t; return c;
}
/* o primeiro certificado é o da empresa */
function validade(pem, agora) {
  try { const x = new crypto.X509Certificate(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/.exec(pem)[0]), ate = Date.parse(x.validTo), dono = /(?:^|\n)CN=([^\n]+)/.exec(x.subject); return { ate: new Date(ate).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }), dias: Math.floor((ate - (agora || Date.now())) / DIA), dono: dono ? dono[1] : null }; } catch (e) { return null; }
}

/* um pedido. → { http, json } | { erro }: o erro nunca traz o endereço, o cabeçalho nem o corpo cru */
function pedirHttp({ host, caminho, metodo, headers, corpo, cred }) {
  return new Promise((ok) => {
    let acabou = false; const fim = (x) => { if (acabou) return; acabou = true; clearTimeout(rel); ok(x); }; let req = null; const rel = setTimeout(() => { fim({ erro: 'o banco não respondeu em ' + PRAZO / 1000 + ' segundos' }); if (req) req.destroy(); }, PRAZO);
    try {
      req = https.request(Object.assign({ host, path: caminho, method: metodo, headers, agent: false }, cred ? { cert: cred.pem, key: cred.pem, passphrase: cred.senha } : {}), (r) => {
        const partes = []; let n = 0; r.on('data', (d) => { n += d.length; if (n > TETO) { fim({ erro: 'a resposta do banco veio grande demais' }); r.destroy(); } else partes.push(d); });
        r.on('end', () => { let json = null; try { json = JSON.parse(Buffer.concat(partes).toString('utf8')); } catch (e) { /* sem JSON */ } fim({ http: r.statusCode, json }); }); r.on('error', () => fim({ erro: 'a resposta do banco foi cortada' }));
      });
      req.on('error', (e) => fim({ erro: cred && !abreCom(cred.pem, cred.senha) ? 'a senha do certificado (BB_CERT_SENHA) não abre o certificado' : 'não conectei no banco (' + (e.code || 'erro') + ')' })); if (corpo) req.write(corpo); req.end();
    } catch (e) { fim({ erro: cred && !abreCom(cred.pem, cred.senha) ? 'a senha do certificado (BB_CERT_SENHA) não abre o certificado' : 'o certificado não foi aceito (' + ((e && e.code) || 'erro') + ')' }); }
  });
}
/* o que o banco escreveu do erro, curto. Se ele repetir uma chave nossa, sai coberta */
function dito(j, cred) { let t = null; if (objeto(j)) { const e = Array.isArray(j.erros) ? j.erros[0] : Array.isArray(j.errors) ? j.errors[0] : j; t = e && (e.mensagem || e.textoMensagemErro || e.message || e.error_description || e.error); } if (typeof t !== 'string') return null; for (const k of ['appKey', 'id', 'segredo', 'senha']) if (cred[k]) t = t.split(cred[k]).join('***'); return t.replace(/\s+/g, ' ').slice(0, 160); }

const chaves = new Map();   /* a autorização de cada empresa vale uns 10 minutos */
async function autorizar(o) {
  const k = o.cred.id, agora = (o.agora || Date.now)(), g = chaves.get(k); if (g && g.ate > agora) return { ok: true, t: g.t }; const corpo = 'grant_type=client_credentials&scope=' + ESCOPO;
  const r = await o.pedir({ host: OAUTH, caminho: '/oauth/token', metodo: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(o.cred.id + ':' + o.cred.segredo).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(corpo) }, corpo });
  if (r.erro) return { ok: false, http: null, erro: 'autorização: ' + r.erro }; const t = objeto(r.json) && r.json.access_token; if (r.http !== 200 && r.http !== 201 || typeof t !== 'string' || !t) return { ok: false, http: r.http, erro: 'o banco não autorizou (HTTP ' + r.http + (dito(r.json, o.cred) ? ': ' + dito(r.json, o.cred) : '') + ')' };
  chaves.set(k, { t, ate: agora + Math.max(0, (Number(r.json.expires_in) || 600) - 60) * 1000 }); return { ok: true, t };
}
/* 5012026, e não 05012026: o banco não aceita o zero na frente */
const dataBB = (d) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d); return String(Number(m[3] + m[2] + m[1])); }, semZero = (x) => String(x).replace(/\D/g, '').replace(/^0+(?=\d)/, '');

async function extrato(o0) {
  const o = Object.assign({ pedir: pedirHttp, espera: (ms) => new Promise((k) => setTimeout(k, ms)) }, o0), nao = (erro, http) => ({ ok: false, erro, http: http == null ? null : http, paginas: lidas }); let lidas = 0;
  if (!/^\d{4}-\d\d-\d\d$/.test(o.de) || !/^\d{4}-\d\d-\d\d$/.test(o.ate) || o.de > o.ate) return nao('período inválido'); if ((Date.parse(o.ate) - Date.parse(o.de)) / DIA + 1 > MAX_DIAS) return nao('o banco só dá até ' + MAX_DIAS + ' dias por vez');
  const ag = semZero(o.agencia), cc = semZero(o.conta); if (!ag || !cc) return nao('sem a agência ou a conta');
  const lancamentos = []; let total = null, refez = false;
  for (let pag = 1; ; pag++) {
    if (pag > MAX_PAGINAS) return nao('passou de ' + MAX_PAGINAS + ' páginas');
    let r = null; for (let t = 0; ; t++) {
      const a = await autorizar(o); if (!a.ok) return nao(a.erro, a.http);
      r = await o.pedir({ host: API, metodo: 'GET', cred: o.cred, headers: { Authorization: 'Bearer ' + a.t, 'Content-Type': 'application/json', Accept: 'application/json' },
        caminho: '/v2/conta-corrente/agencia/' + ag + '/conta/' + cc + '?gw-dev-app-key=' + encodeURIComponent(o.cred.appKey) + '&numeroPaginaSolicitacao=' + pag + '&quantidadeRegistroPaginaSolicitacao=' + POR_PAGINA + '&dataInicioSolicitacao=' + dataBB(o.de) + '&dataFimSolicitacao=' + dataBB(o.ate) });
      if (r.http === 401 && !refez) { refez = true; chaves.delete(o.cred.id); continue; }   /* a autorização venceu no meio: pede outra, uma vez */
      if ((r.http === 429 || r.http >= 500) && t < ESPERAS.length) { await o.espera(ESPERAS[t]); continue; } break;
    }
    if (r.erro) return nao(r.erro); if (r.http === 404 && pag === 1) return { ok: true, vazio: true, lancamentos: [], paginas: 0, diz: dito(r.json, o.cred) };
    if (r.http === 200) lidas++;   /* o banco respondeu a consulta: conta, dê pra ler ou não (Codex #2567) */
    const j = r.json; if (r.http !== 200 || !objeto(j) || !Array.isArray(j.listaLancamento)) return nao('o banco respondeu HTTP ' + r.http + (dito(j, o.cred) ? ': ' + dito(j, o.cred) : ', e não deu pra ler'), r.http);
    if (Number(j.numeroPaginaAtual) !== pag) return nao('o banco mandou a página ' + j.numeroPaginaAtual + ' no lugar da ' + pag);
    lancamentos.push(...j.listaLancamento); if (total === null) total = Number(j.quantidadeTotalRegistro); const prox = Number(j.numeroPaginaProximo) || 0; if (!prox) { if (Number.isFinite(total) && total !== lancamentos.length) return nao('o banco disse ' + total + ' lançamentos e mandou ' + lancamentos.length); return { ok: true, lancamentos, paginas: pag }; }
    if (prox !== pag + 1) return nao('o banco pulou da página ' + pag + ' pra ' + prox);
  }
}
module.exports = { credencial, validade, extrato, pedirHttp, _chaves: chaves };
