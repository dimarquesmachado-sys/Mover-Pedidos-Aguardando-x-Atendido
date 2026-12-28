'use strict';
/* lib/drive-imagens-canva.js — o "Do Canva" da tela Criar fotos (AMB e GOOD). O dono, 28/12/2026: "Tem alguma forma d trazer a imagem do canva? Sem ser copiando e
   colando? … Isso exportando eu sei, queria algo mais facil e rapido" · "ate dar essa opção, qual, ou quais entao. Se 1, ou se 12 fotos".

   A Connect API do Canva (canva.dev/docs/connect), só leitura: procurar o projeto (design:meta:read), ver as páginas e exportar as escolhidas (design:content:read).
   Quem liga é o admin, em /<pasta>/fotos-canva: as chaves do app são envs, e a conta do Canva é autorizada por empresa (a volta passa pela confirmação do admin,
   lib/http/autorizacao-confirmada). O refresh do Canva é de USO ÚNICO: uma renovação por vez, e o novo vai pro disco antes de valer.
   Token e chave nunca saem do servidor, nem os endereços de download (a foto passa por aqui). */
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const { gravarAtomico } = require('./escrita-atomica');
const API = 'https://api.canva.com/rest/v1', ESCOPOS = 'design:meta:read design:content:read';
const MAX = 12, TAM_FOTO = 40 * 1024 * 1024, VALE_PEDIDO = 10 * 60 * 1000;
const idServe = (s) => /^[A-Za-z0-9_-]{6,80}$/.test(String(s || ''));
const daCanva = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && /(^|\.)canva\.com$/.test(x.hostname); } catch { return false; } };
class Aviso extends Error { constructor(m, st) { super(m); this.st = st || 502; } }

/** @param {{ arquivo: string, app: () => ({id, segredo}), volta: string, rotulo: string, buscar?: typeof fetch, agora?: () => number, emprestar?: () => any }} o   `emprestar`: a empresa do mesmo dono que já ligou o Canva */
function criar({ arquivo, app, volta, rotulo, buscar = fetch, agora = Date.now, emprestar = () => null }) {
  const pedidos = new Map(), prontos = new Map();   /* state → { verificador, ate }; job → { urls, ate } */
  const limpa = (m) => { for (const [k, v] of m) if (v.ate <= agora()) m.delete(k); };
  const ler = () => { try { const t = JSON.parse(fs.readFileSync(arquivo, 'utf8')); return t && t.refresh ? t : null; } catch { return null; } };
  const temApp = () => { const a = app(); return !!(a.id && a.segredo); };

  async function pedir(url, op, ms = 30000) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
    try { const r = await buscar(url, Object.assign({ signal: c.signal }, op)), txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch { j = null; } return { st: r.status, ok: r.ok, j: j || {} }; }
    catch (e) { throw new Aviso(e.name === 'AbortError' ? 'o Canva demorou demais pra responder' : 'não consegui falar com o Canva'); } finally { clearTimeout(t); }
  }
  async function pedirToken(campos) {
    const a = app(), r = await pedir(API + '/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: 'Basic ' + Buffer.from(a.id + ':' + a.segredo).toString('base64') }, body: new URLSearchParams(campos).toString() }, 60000);
    if (!r.ok || !r.j.access_token || !r.j.refresh_token) return { erro: String(r.j.error || r.j.code || ('HTTP ' + r.st)).slice(0, 60), st: r.st };
    const t = { acesso: r.j.access_token, refresh: r.j.refresh_token, vence: agora() + (Number(r.j.expires_in) > 0 ? Number(r.j.expires_in) : 3600) * 1000 };
    gravarAtomico(arquivo, JSON.stringify(t), { modo: 0o600, sincronizar: true }); return { t };
  }
  let renovando = null;
  async function renovar(usado) {
    const t = ler(); if (!t) throw new Aviso('falta-canva', 409);
    if (usado && t.acesso !== usado) return t.acesso;   /* outro pedido já renovou */
    const r = await pedirToken({ grant_type: 'refresh_token', refresh_token: t.refresh });
    if (r.t) return r.t.acesso;
    const novo = ler(); if (novo && novo.refresh !== t.refresh) return novo.acesso;   /* o processo antigo renovou durante o deploy */
    if (/invalid_grant/.test(r.erro)) { gravarAtomico(arquivo, '{}', { modo: 0o600 }); console.error('[' + rotulo + ' CANVA] a autorização venceu: ligar de novo'); throw new Aviso('falta-canva', 409); }
    throw new Aviso('o Canva não renovou o acesso (' + r.erro + '): tente de novo daqui a pouco');   /* não é certeza que morreu: fica guardado */
  }
  const renovarUma = (usado) => (renovando = renovando || renovar(usado).finally(() => { renovando = null; }));
  async function acesso() { if (!temApp()) throw new Aviso('falta-canva', 409); const t = ler(); if (!t) throw new Aviso('falta-canva', 409); return t.vence - 60000 > agora() ? t.acesso : renovarUma(t.acesso); }

  /* a conta que vale aqui: a desta empresa; sem ela, a de outra do mesmo dono (28/12: "Uso o canva, o mesmo pra girassol, good e amb"). Quem renova é sempre a DONA
     da ligação, no arquivo dela: o refresh é de uso único, e três cópias se derrubariam */
  const propria = { ligada: () => temApp() && !!ler(), acesso, renovarUma };
  const conta = () => (propria.ligada() ? propria : emprestar() || propria);

  async function canva(rota, corpo) {
    const de = conta(); let t = await de.acesso();
    for (let vez = 0; ; vez++) {
      const r = await pedir(API + rota, corpo ? { method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) } : { headers: { Authorization: 'Bearer ' + t } });
      if (r.ok) return r.j;
      if (r.st === 401 && !vez) { t = await de.renovarUma(t); continue; }
      const cod = String(r.j.code || '');
      if (r.st === 404) throw new Aviso('não achei esse projeto no Canva: ele é da conta que foi ligada aqui?', 404);
      if (r.st === 403) throw new Aviso(cod === 'license_required' ? 'o projeto usa item pago do Canva que esta conta não tem' : 'a conta do Canva ligada aqui não pode abrir esse projeto', 403);
      if (r.st === 429) throw new Aviso('o Canva pediu pra esperar um pouco: tente de novo daqui a um minuto', 429);
      throw new Aviso('o Canva recusou' + (cod ? ' (' + cod.slice(0, 60) + ')' : ' (HTTP ' + r.st + ')'));
    }
  }

  function conectar() {
    if (!temApp()) throw new Aviso('faltam as chaves do Canva no Render', 409);
    limpa(pedidos); const state = crypto.randomBytes(32).toString('base64url'), verificador = crypto.randomBytes(64).toString('base64url');
    pedidos.set(state, { verificador, ate: agora() + VALE_PEDIDO });
    return 'https://www.canva.com/api/oauth/authorize?' + new URLSearchParams({ code_challenge_method: 'S256', code_challenge: crypto.createHash('sha256').update(verificador).digest('base64url'), response_type: 'code', client_id: app().id, scope: ESCOPOS, state, redirect_uri: volta }).toString().replace(/\+/g, '%20');
  }
  /** A volta do Canva: só vale o pedido que nasceu aqui, uma vez, por 10 minutos. Devolve { ok, texto }. */
  async function voltou(sp) {
    limpa(pedidos); const p = pedidos.get(sp.get('state') || ''); pedidos.delete(sp.get('state') || '');
    if (sp.get('error')) return { texto: 'O Canva não autorizou. Se você cancelou sem querer, é só tentar de novo.' };
    if (!p || !sp.get('code')) return { texto: 'Este pedido de autorização venceu ou já foi usado. Volte na página de ligar o Canva e clique em Conectar de novo.' };
    let r; try { r = await pedirToken({ grant_type: 'authorization_code', code: sp.get('code'), code_verifier: p.verificador, redirect_uri: volta }); } catch (e) { return { texto: 'Não ligou: ' + e.message + '. Tente de novo.' }; }
    if (!r.t) { console.error('[' + rotulo + ' CANVA] não ligou: ' + r.erro); return { texto: 'O Canva recusou a ligação (' + r.erro + '). Confira se as duas chaves no Render são deste app e tente de novo.' }; }
    console.log('[' + rotulo + ' CANVA] conta do Canva ligada'); return { ok: true, texto: 'Canva ligado. Pode fechar esta página e clicar em Do Canva na tela Criar fotos.' };
  }

  const capa = (t) => (t && daCanva(t.url) ? t.url : '');
  async function projetos(q, ordem) {
    const j = await canva('/designs?' + new URLSearchParams(Object.assign({ limit: '40', sort_by: ordem === 'az' ? 'title_ascending' : 'modified_descending' }, q ? { query: q.slice(0, 200) } : {})));
    return { projetos: (j.items || []).filter((x) => idServe(x.id)).map((x) => ({ id: x.id, titulo: String(x.title || 'Sem título').slice(0, 120), capa: capa(x.thumbnail), paginas: x.page_count || null, em: (x.updated_at || 0) * 1000 })) };
  }
  async function paginas(d) {
    const p = (await canva('/designs/' + d)).design || {}; let l = [];
    /* a lista com as miniaturas é "preview" na API do Canva: sem ela, ficam os números */
    try { l = ((await canva('/designs/' + d + '/pages?limit=60')).items || []).map((x) => ({ n: x.page_number || x.index, capa: capa(x.thumbnail) })).filter((x) => x.n >= 1); } catch (e) { if (e.message === 'falta-canva') throw e; }
    if (!l.length) l = Array.from({ length: Math.min(60, p.page_count || 1) }, (_, i) => ({ n: i + 1, capa: '' }));
    return { titulo: String(p.title || 'Sem título').slice(0, 120), paginas: l, total: p.page_count || l.length };
  }
  async function exportar(d, quais) {
    const j = (await canva('/exports', { design_id: d, format: { type: 'png', pages: quais } })).job || {};
    if (!idServe(j.id)) throw new Aviso('o Canva não começou a exportar'); return { job: j.id };
  }
  async function estado(id) {
    limpa(prontos); const ja = prontos.get(id); if (ja) return ja;
    const j = (await canva('/exports/' + id)).job || {};
    if (j.status === 'failed') throw new Aviso(j.error && j.error.code === 'license_required' ? 'o projeto usa item pago do Canva que esta conta não tem' : j.error && j.error.code === 'approval_required' ? 'este projeto precisa de aprovação no Canva antes de exportar' : 'o Canva não conseguiu exportar: tente de novo');
    if (j.status !== 'success') return null;
    const urls = (j.urls || []).filter(daCanva); if (!urls.length) throw new Aviso('o Canva não devolveu as fotos');
    const p = { urls, ate: agora() + 60 * 60 * 1000 }; prontos.set(id, p); return p;
  }
  async function foto(id, i) {
    const p = await estado(id); if (!p || !p.urls[i]) throw new Aviso('essa foto não está pronta', 404);
    const c = new AbortController(), t = setTimeout(() => c.abort(), 60000);
    try {
      const r = await buscar(p.urls[i], { signal: c.signal }); if (!r.ok) throw new Aviso('o Canva não entregou a foto (HTTP ' + r.status + ')');
      const b = Buffer.from(await r.arrayBuffer()); if (b.length > TAM_FOTO || b.length < 8 || b.readUInt32BE(0) !== 0x89504e47) throw new Aviso('a foto do Canva não chegou direito'); return b;
    } catch (e) { throw e instanceof Aviso ? e : new Aviso('a foto do Canva não chegou: tente de novo'); } finally { clearTimeout(t); }
  }

  /** As rotas, com o admin já conferido pelo módulo. Devolve true se respondeu. */
  async function rota({ metodo, sub, query, lerCorpo, quem, json, res }) {
    try {
      const d = query.get('d'), job = query.get('job');
      if (metodo === 'GET' && sub === 'canva') { const c = conta(); json(res, 200, Object.assign({ temApp: temApp(), ligado: c.ligada() }, c === propria ? {} : { de: c.empresa })); }
      else if (metodo === 'POST' && sub === 'canva-conectar') { json(res, 200, { url: conectar() }); console.log('[' + rotulo + ' CANVA] ' + quem + ' foi autorizar'); }
      else if (metodo === 'GET' && sub === 'canva-projetos') json(res, 200, await projetos(String(query.get('q') || '').trim(), query.get('ordem')));
      else if (metodo === 'GET' && sub === 'canva-paginas') { if (!idServe(d)) throw new Aviso('projeto inválido', 400); json(res, 200, await paginas(d)); }
      else if (metodo === 'POST' && sub === 'canva-exportar') {
        const b = await lerCorpo() || {}, l = Array.isArray(b.paginas) ? b.paginas : [];
        if (!idServe(b.d) || !l.length || l.length > MAX || new Set(l).size !== l.length || !l.every((n) => Number.isInteger(n) && n >= 1 && n <= 500)) throw new Aviso('escolha de 1 a 12 páginas', 400);
        json(res, 200, await exportar(b.d, l.slice().sort((x, y) => x - y)));
      } else if (metodo === 'GET' && sub === 'canva-job') { if (!idServe(job)) throw new Aviso('pedido inválido', 400); const p = await estado(job); json(res, 200, { pronto: !!p, n: p ? p.urls.length : 0 }); }
      else if (metodo === 'GET' && sub === 'canva-foto') {
        const i = Number(query.get('i')); if (!idServe(job) || !Number.isInteger(i) || i < 0 || i >= MAX) throw new Aviso('pedido inválido', 400);
        const b = await foto(job, i); res.writeHead(200, { 'Content-Type': 'image/png', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' }); res.end(b);
      } else return false;
    } catch (e) { if (!(e instanceof Aviso)) console.error('[' + rotulo + ' CANVA] ' + e.message); json(res, e.st || 502, { erro: e instanceof Aviso ? e.message : 'não deu certo com o Canva: tente de novo' }); }
    return true;
  }
  return { rota, voltou, propria };
}

/** A montagem de cada empresa. As chaves do app: <EMP>IMG_CANVA_CLIENT_ID/_SECRET, ou as comuns CANVA_CLIENT_ID/CANVA_CLIENT_SECRET (um app só serve a todas).
    `grupo`: as empresas que usam a MESMA conta do Canva — ligou numa, vale nas outras. Empresa sem grupo só usa a dela. */
const GRUPOS = new Map();   /* grupo → Map(pasta → a ligação dela) */
function daEmpresa({ pasta, prefixo, disco, grupo, empresa }) {
  const env = (n) => String(process.env[prefixo + '_' + n] || process.env[n] || '').trim();
  const base = String(process.env.RENDER_EXTERNAL_URL || 'https://mover-pedidos-aguardando-x-atendido.onrender.com').replace(/\/+$/, ''), volta = base + '/' + pasta + '/canva/callback';
  const dele = grupo ? GRUPOS.get(grupo) || GRUPOS.set(grupo, new Map()).get(grupo) : new Map();
  const emprestar = () => { for (const [p, c] of dele) if (p !== pasta && c.ligada()) return c; return null; };
  const c = Object.assign(criar({ emprestar, arquivo: path.join(disco, 'canva.json'), rotulo: pasta, volta, app: () => ({ id: env('CANVA_CLIENT_ID'), segredo: env('CANVA_CLIENT_SECRET') }) }), { volta });
  dele.set(pasta, Object.assign(c.propria, { empresa })); return c;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** A página de ligar, passo a passo; com `aviso`, a da volta do Canva. */
function telaLigar({ pasta, sessao, empresa, volta, aviso }) {
  return fs.readFileSync(path.join(__dirname, 'drive-imagens-canva-tela.html'), 'utf8').split('{{PASTA}}').join(pasta).split('{{SESSAO}}').join(sessao).split('{{EMPRESA}}').join(esc(empresa)).split('{{VOLTA}}').join(esc(volta))
    .replace('{{AVISO}}', () => (aviso ? '<div id="av" class="' + (aviso.ok ? 'ok' : 'err') + '">' + (aviso.ok ? '✔ ' : '') + esc(aviso.texto) + '</div>' : ''));
}
module.exports = { criar, daEmpresa, telaLigar };
