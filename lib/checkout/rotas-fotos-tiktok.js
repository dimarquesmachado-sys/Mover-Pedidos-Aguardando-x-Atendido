'use strict';
/* lib/checkout/rotas-fotos-tiktok.js — O TIKTOK SÓ ACEITA 9 FOTOS (28/12/2026).
   O dono: "o tiktok só deixa 9 fotos. então tem isso de bolar um esquema pra exportar só 9 pro tiktok, seja criando algum jeito, seja excluindo e logo depois já
   reinserindo as imagens". A exportação do Bling manda todas as fotos do produto, e não tem como escolher. A Esteira pede aqui: `cortar` antes de exportar pro TikTok
   (o produto fica com as 9 primeiras) e `devolver` logo depois.

   NENHUMA FOTO SE PERDE: a lista inteira é gravada no disco ANTES de tirar a primeira, e só sai de lá quando o Bling confirmou que elas voltaram. Se o navegador
   fechar, a internet cair ou o servidor reiniciar no meio, a vigia devolve sozinha (GUARDA_MS depois do corte, e tenta de novo até conseguir).
   Se alguém trocou as fotos do produto nesse meio-tempo, valem as novas: nada é devolvido por cima.
   Só mexe nas fotos por link (as que o painel manda). Foto enviada direto pro Bling não tem como voltar: com 9 ou mais dessas, não mexe e diz.

     POST <prefixo>/fotos-tiktok { acao: 'cortar' | 'devolver', id }   (só o admin; um produto por vez) → { ok, … } | { ok: false, erro }
     GET  <prefixo>/fotos-tiktok → { ok, pendentes: [{ id, fotos, desde, tentativas }] } */
const path = require('path'), fs = require('fs');
const MAX = 9, GUARDA_MS = 20 * 60000, RONDA_MS = 5 * 60000, ARQ = '_fotos-tiktok.json';
const filas = new Map();   /* um pedido por produto de cada vez, no processo inteiro */
function naVez(chave, f) { const p = (filas.get(chave) || Promise.resolve()).then(f, f), fim = p.then(() => {}, () => {}); filas.set(chave, fim); fim.then(() => { if (filas.get(chave) === fim) filas.delete(chave); }); return p; }
const doProduto = (p, qual) => ((((p && p.midia) || {}).imagens || {})[qual] || []);
const links = (p) => doProduto(p, 'externas').map((x) => x && x.link).filter(Boolean);
const msg = (e) => String((e && e.message) || e).slice(0, 200);

/** @param {{ empresa: string, dir: string, bling: () => any, agora?: () => number }} o */
function criarPeca({ empresa, dir, bling, agora = Date.now }) {
  const arq = path.join(dir, ARQ);
  /* ilegível NÃO é vazio: gravar por cima perderia as fotos guardadas */
  const ler = () => { let t; try { t = fs.readFileSync(arq, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return {}; throw e; } const d = JSON.parse(t); if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Error('o arquivo das fotos guardadas está estragado'); return d; };
  const gravar = (d) => { const tmp = arq + '.' + process.pid + '.tmp', f = fs.openSync(tmp, 'w'); try { fs.writeSync(f, JSON.stringify(d)); fs.fsyncSync(f); } finally { fs.closeSync(f); } fs.renameSync(tmp, arq); };
  const guardar = (id, v) => { const d = ler(); d[id] = v; gravar(d); }, tirar = (id) => { const d = ler(); delete d[id]; gravar(d); };
  const cliente = () => { const b = bling(); if (!b) throw new Error('esta empresa não tem o acesso do Bling às imagens'); return b; };

  async function devolver(id) {
    const g = ler()[id]; if (!g) return { ok: true, nada: true };
    const B = cliente(), p = await B.buscarProdutoPorId(id); if (!p) throw new Error('o Bling não devolveu o produto');
    const tem = links(p);
    if (tem.length === g.links.length && tem.every((l, i) => l === g.links[i])) { tirar(id); return { ok: true, fotos: tem.length }; }
    if (!g.forcar && tem.some((l) => !g.links.includes(l))) { tirar(id); console.log(`[fotos-tiktok ${empresa}] ${id}: as fotos foram trocadas no meio; ficam as novas`); return { ok: true, trocadas: true, fotos: tem.length }; }
    await B.atualizarImagens(id, g.links); tirar(id); return { ok: true, fotos: g.links.length };
  }
  async function cortar(id) {
    /* um corte anterior ainda aberto: primeiro devolve, senão a lista guardada passaria a ser a de 9 */
    if (ler()[id]) await devolver(id);
    const B = cliente(), p = await B.buscarProdutoPorId(id); if (!p) throw new Error('o Bling não devolveu o produto');
    const l = links(p), dentro = doProduto(p, 'internas').length, total = l.length + dentro;
    if (total <= MAX) return { ok: true, cortou: false, fotos: total };
    const ficam = MAX - dentro; if (ficam < 1) return { ok: false, erro: `tem ${dentro} fotos enviadas direto no Bling, e essas eu não consigo tirar e devolver` };
    guardar(id, { links: l, em: agora(), tentativas: 0, proxima: agora() + GUARDA_MS });
    try {
      await B.atualizarImagens(id, l.slice(0, ficam));
      /* o Bling tem que ter ficado com links iguais aos guardados: diferentes, a devolução acharia que alguém trocou as fotos, e as outras se perderiam */
      const q = links(await B.buscarProdutoPorId(id)); if (q.length !== ficam || q.some((x) => !l.includes(x))) { guardar(id, Object.assign({}, ler()[id], { forcar: true })); throw new Error('o Bling mudou os links das fotos'); }
    } catch (e) {
      let voltou = true; try { await B.atualizarImagens(id, l); tirar(id); } catch (e2) { voltou = false; }
      return { ok: false, erro: 'não consegui deixar só 9 fotos (' + msg(e) + ')' + (voltou ? '' : '; as fotos estão guardadas e o servidor devolve sozinho') };
    }
    return { ok: true, cortou: true, fotos: total, ficou: MAX };
  }
  /* a vigia: o que ficou sem devolver. Falhou, tenta de novo, cada vez mais espaçado (até 6 h), e nunca desiste */
  async function ronda() {
    let n = 0;
    for (const id of Object.keys(ler())) await naVez(empresa + ':' + id, async () => {
      const g = ler()[id]; if (!g || g.proxima > agora()) return;
      try { await devolver(id); n++; console.log(`[fotos-tiktok ${empresa}] ${id}: as fotos voltaram pela vigia`); }
      catch (e) { const t = (g.tentativas || 0) + 1; guardar(id, Object.assign({}, g, { tentativas: t, proxima: agora() + Math.min(RONDA_MS * 2 ** t, 6 * 3600000) })); console.error(`[fotos-tiktok ${empresa}] ${id}: ainda não devolvi as fotos (tentativa ${t}): ${msg(e)}`); }
    });
    return n;
  }
  const pendentes = () => Object.entries(ler()).map(([id, g]) => ({ id, fotos: g.links.length, desde: new Date(g.em).toISOString(), tentativas: g.tentativas || 0 }));
  return { cortar: (id) => naVez(empresa + ':' + id, () => cortar(id)), devolver: (id) => naVez(empresa + ':' + id, () => devolver(id)), ronda, pendentes };
}

function criar(o) {
  for (const n of ['EMPRESA', 'PREFIXO', 'json', 'lerChaveAdmin', 'validarSessao', 'deps']) if (!o || !o[n]) throw new Error('rotas-fotos-tiktok: falta ' + n);
  const { EMPRESA, PREFIXO, json, lerChaveAdmin, validarSessao } = o, ROTA = PREFIXO + '/fotos-tiktok';
  let peca = null; const P = () => peca || (peca = criarPeca({ empresa: EMPRESA, dir: o.deps().CACHE_DIR, agora: o.agora, bling: o.bling || (() => require('../drive-imagens-da-empresa').blingDe(EMPRESA === 'amb' ? 'ambtotal' : EMPRESA)) }));
  let rodando = false; const t = setInterval(async () => { if (rodando) return; rodando = true; try { await P().ronda(); } catch (e) { console.error(`[fotos-tiktok ${EMPRESA}] a vigia não rodou: ${msg(e)}`); } finally { rodando = false; } }, RONDA_MS); if (t.unref) t.unref();
  return async function rota(req, res, p, method, urlObj) {
    if (p !== ROTA) return false;
    const D = o.deps() || {}, k = lerChaveAdmin(req, urlObj), s = validarSessao(req.headers && req.headers.cookie), daChave = !!process.env.ADMIN_KEY && k === process.env.ADMIN_KEY;
    if (!(daChave || (s && typeof D.ehAdmin === 'function' && D.ehAdmin(s)))) { json(res, 404, { error: 'not found' }); return true; }
    try {
      if (method === 'GET') { json(res, 200, { ok: true, empresa: EMPRESA, pendentes: P().pendentes() }); return true; }
      if (method !== 'POST') { json(res, 405, { ok: false, erro: 'só GET e POST' }); return true; }
      const csrf = daChave ? null : require('../http/acao-segura').recusaCsrf(req, method); if (csrf) { json(res, 403, { ok: false, erro: csrf }); return true; }
      let b = null; try { b = await D.readBody(req); if (typeof b === 'string') b = JSON.parse(b || '{}'); } catch (e) { b = null; }
      const id = String((b && b.id) || ''), acao = b && b.acao; if (!/^\d{1,20}$/.test(id) || (acao !== 'cortar' && acao !== 'devolver')) { json(res, 400, { ok: false, erro: 'mande a acao (cortar ou devolver) e o id do produto' }); return true; }
      json(res, 200, Object.assign({ empresa: EMPRESA }, await P()[acao](id)));
    } catch (e) { console.error(`[fotos-tiktok ${EMPRESA}] ${msg(e)}`); json(res, 200, { ok: false, empresa: EMPRESA, erro: msg(e) }); }
    return true;
  };
}
module.exports = { criar, criarPeca, MAX, GUARDA_MS, ARQ };
