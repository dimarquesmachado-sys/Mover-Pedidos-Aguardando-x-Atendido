'use strict';
/* lib/checkout/rotas-fotos-tiktok.js — O TIKTOK SÓ ACEITA 9 FOTOS (28/12/2026).
   O dono: "o tiktok só deixa 9 fotos. então tem isso de bolar um esquema pra exportar só 9 pro tiktok, seja criando algum jeito, seja excluindo e logo depois já
   reinserindo as imagens". A exportação do Bling manda todas as fotos do produto, e não tem como escolher. A Esteira pede aqui: `cortar` antes de exportar pro TikTok
   (o produto fica com as 9 primeiras) e `devolver` logo depois.

   NENHUMA FOTO SE PERDE: a lista inteira é gravada no disco ANTES de tirar a primeira, e só sai de lá quando o Bling confirmou que elas voltaram. Se o navegador
   fechar, a internet cair ou o servidor reiniciar no meio, a vigia devolve sozinha (GUARDA_MS depois do corte, e tenta de novo até conseguir).
   A guarda nasce SEM CONFERIR (`forcar`): só depois de ler o Bling e ver que ficaram os mesmos links é que uma foto diferente quer dizer "alguém trocou"; antes disso, na
   dúvida, voltam todas (Codex #2402). Duas abas exportando o mesmo produto: a 2ª é recusada até a 1ª devolver (`dono` = a exportação que pediu).
   Se alguém trocou as fotos do produto nesse meio-tempo, valem as novas: nada é devolvido por cima.
   Só mexe nas fotos por link (as que o painel manda). Foto enviada direto pro Bling não tem como voltar: com 9 ou mais dessas, não mexe e diz.

     POST <prefixo>/fotos-tiktok { acao: 'cortar' | 'devolver', id, dono }   (só o admin; um produto por vez) → { ok, … } | { ok: false, erro, intacto?, ocupado? }  (intacto: o produto não foi mexido; ocupado: outra exportação está com ele)
     POST … { acao: 'conferir', ids: [...] } → { ok, presas: [ids que ainda estão com 9 fotos] }
     GET  <prefixo>/fotos-tiktok → { ok, pendentes: [{ id, fotos, desde, tentativas }] } */
const path = require('path'), fs = require('fs');
const MAX = 9, GUARDA_MS = 20 * 60000, RONDA_MS = 5 * 60000, ARQ = '_fotos-tiktok.json';
const filas = new Map();   /* um pedido por produto de cada vez, no processo inteiro */
function naVez(chave, f) { const p = (filas.get(chave) || Promise.resolve()).then(f, f), fim = p.then(() => {}, () => {}); filas.set(chave, fim); fim.then(() => { if (filas.get(chave) === fim) filas.delete(chave); }); return p; }
const doProduto = (p, qual) => ((((p && p.midia) || {}).imagens || {})[qual] || []);
const links = (p) => doProduto(p, 'externas').map((x) => x && x.link).filter(Boolean);
const iguais = (a, b) => a.length === b.length && a.every((l, i) => l === b[i]);
const msg = (e) => String((e && e.message) || e).slice(0, 200);

/** @param {{ empresa: string, dir: string, bling: () => any, agora?: () => number }} o */
function criarPeca({ empresa, dir, bling, agora = Date.now }) {
  const arq = path.join(dir, ARQ);
  /* ilegível NÃO é vazio: gravar por cima perderia as fotos guardadas */
  const ler = () => { let t; try { t = fs.readFileSync(arq, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return {}; throw e; } const d = JSON.parse(t); if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Error('o arquivo das fotos guardadas está estragado'); return d; };
  const gravar = (d) => { const tmp = arq + '.' + process.pid + '.tmp', f = fs.openSync(tmp, 'w'); try { fs.writeSync(f, JSON.stringify(d)); fs.fsyncSync(f); } finally { fs.closeSync(f); } fs.renameSync(tmp, arq); };
  const guardar = (id, v) => { const d = ler(); d[id] = v; gravar(d); }, tirar = (id) => { const d = ler(); delete d[id]; gravar(d); };
  /* a exportação só começa depois do último corte: enquanto a mesma exportação segue cortando, o prazo dos produtos que ela já cortou recomeça (Codex #2402) */
  const renovar = (dono) => { const d = ler(), l = dono ? Object.values(d).filter((g) => g.dono === dono) : []; if (!l.length) return; for (const g of l) { g.em = agora(); g.proxima = agora() + GUARDA_MS; } gravar(d); };
  const cliente = () => { const b = bling(); if (!b) throw new Error('esta empresa não tem o acesso do Bling às imagens'); return b; };

  async function devolver(id, dono) {
    const g = ler()[id]; if (!g || (dono != null && g.dono !== dono)) return { ok: true, nada: true };
    /* quem cortou pediu de volta: a exportação acabou. Falhando agora, a vigia tenta já na próxima ronda, e qualquer um pode devolver */
    if (dono != null && !g.acabou) { g.acabou = true; g.proxima = agora(); guardar(id, g); }
    const B = cliente(), p = await B.buscarProdutoPorId(id); if (!p) throw new Error('o Bling não devolveu o produto');
    const tem = links(p);
    if (iguais(tem, g.links)) { tirar(id); return { ok: true, fotos: tem.length }; }
    /* `ficou` = as que o Bling mostrou logo depois do corte: outra lista, ou outra ordem, é alguém que mexeu (também quem apagou uma) */
    if (!g.forcar && !iguais(tem, g.ficou || [])) { tirar(id); console.log(`[fotos-tiktok ${empresa}] ${id}: as fotos foram trocadas no meio; ficam as novas`); return { ok: true, trocadas: true, fotos: tem.length }; }
    /* daqui em diante quem mexe é a devolução: se ela parar pela metade, o que ficar não é "alguém trocou" */
    guardar(id, Object.assign({}, g, { forcar: true })); await B.atualizarImagens(id, g.links); tirar(id); return { ok: true, fotos: g.links.length };
  }
  async function cortar(id, dono) {
    renovar(dono); const aberto = ler()[id];
    if (aberto && aberto.dono !== dono && !aberto.acabou && agora() < aberto.em + GUARDA_MS) return { ok: false, intacto: true, ocupado: true, erro: 'outra aba está exportando este produto pro TikTok agora: espere ela terminar' };
    /* um corte anterior ainda aberto: primeiro devolve, senão a lista guardada passaria a ser a de 9 */
    if (aberto) await devolver(id);
    const B = cliente(), p = await B.buscarProdutoPorId(id); if (!p) throw new Error('o Bling não devolveu o produto');
    const l = links(p), dentro = doProduto(p, 'internas').length, total = l.length + dentro;
    if (total <= MAX) return { ok: true, cortou: false, fotos: total };
    const ficam = MAX - dentro; if (ficam < 1) return { ok: false, intacto: true, erro: `tem ${dentro} fotos enviadas direto no Bling, e essas eu não consigo tirar e devolver` };
    const g = { links: l, dono, em: agora(), forcar: true, tentativas: 0, proxima: agora() + GUARDA_MS }; guardar(id, g);
    try {
      await B.atualizarImagens(id, l.slice(0, ficam));
      /* o Bling tem que ter ficado com links iguais aos guardados: diferentes, a devolução acharia que alguém trocou as fotos, e as outras se perderiam */
      const q = links(await B.buscarProdutoPorId(id)); if (q.length !== ficam || q.some((x) => !l.includes(x))) throw new Error('o Bling mudou os links das fotos');
      guardar(id, Object.assign(g, { forcar: false, ficou: q }));
    } catch (e) {
      let voltou = true; try { await B.atualizarImagens(id, l); tirar(id); } catch (e2) { voltou = false; }
      return { ok: false, intacto: voltou, erro: 'não consegui deixar só 9 fotos (' + msg(e) + ')' + (voltou ? '' : '; as fotos estão guardadas e o servidor devolve sozinho') };
    }
    return { ok: true, cortou: true, fotos: total, ficou: MAX };
  }
  /* a vigia: o que ficou sem devolver. Falhou, tenta de novo, cada vez mais espaçado (até 6 h), e nunca desiste */
  async function ronda() {
    let n = 0;
    for (const id of Object.keys(ler())) await naVez(empresa + ':' + id, async () => {
      const g = ler()[id]; if (!g || g.proxima > agora()) return;
      try { await devolver(id); n++; console.log(`[fotos-tiktok ${empresa}] ${id}: as fotos voltaram pela vigia`); }
      catch (e) { const t = (g.tentativas || 0) + 1; guardar(id, Object.assign({}, ler()[id] || g, { tentativas: t, proxima: agora() + Math.min(RONDA_MS * 2 ** t, 6 * 3600000) })); console.error(`[fotos-tiktok ${empresa}] ${id}: ainda não devolvi as fotos (tentativa ${t}): ${msg(e)}`); }
    });
    return n;
  }
  /* antes de exportar pra qualquer loja: dos produtos pedidos, quais seguem com 9 fotos. O que já podia ter voltado volta aqui; o que o Bling pode ainda estar exportando espera */
  async function conferir(ids) {
    const presas = [];
    for (const id of ids.filter((x) => ler()[x])) await naVez(empresa + ':' + id, async () => { const g = ler()[id]; if (!g) return; if (!g.acabou && g.proxima > agora()) { presas.push(id); return; } try { await devolver(id); } catch (e) { presas.push(id); } });
    return { ok: true, presas };
  }
  const pendentes = () => Object.entries(ler()).map(([id, g]) => ({ id, fotos: g.links.length, desde: new Date(g.em).toISOString(), tentativas: g.tentativas || 0 }));
  return { cortar: (id, dono = '') => naVez(empresa + ':' + id, () => cortar(id, dono)), devolver: (id, dono = '') => naVez(empresa + ':' + id, () => devolver(id, dono)), ronda, pendentes, conferir };
}

/* A vigia começa com o servidor (index.js), não com a rota: a rota só é montada no 1º pedido ao checkout, e depois de um reinício ninguém pediria (Codex #2402).
   Sem nada guardado, só olha se o arquivo existe. */
const blingDa = (id) => () => require('../drive-imagens-da-empresa').blingDe(id);
async function passada(op = {}) {
  const reg = op.registro || require('../empresas/registro').carregar({ servico: 'mover-pedidos' }); let n = 0;
  for (const e of reg.ativas()) {
    try { const dir = (op.dirDe || ((id) => require('./montar-checkout-empresa').cacheDirDe(id, { registro: reg })))(e.id); if (fs.existsSync(path.join(dir, ARQ))) n += await criarPeca({ empresa: e.id, dir, bling: op.bling || blingDa(e.id), agora: op.agora }).ronda(); }
    catch (x) { console.error(`[fotos-tiktok ${e.id}] a vigia não rodou: ${msg(x)}`); }
  }
  return n;
}
function iniciarVigia() { let rodando = false; return require('../agendas-do-processo').aCada('fotos-tiktok.vigia', RONDA_MS, async () => { if (rodando) return; rodando = true; try { await passada(); } catch (e) { console.error('[fotos-tiktok] a vigia não rodou: ' + msg(e)); } finally { rodando = false; } }, { unref: true }); }

function criar(o) {
  for (const n of ['EMPRESA', 'PREFIXO', 'json', 'lerChaveAdmin', 'validarSessao', 'deps']) if (!o || !o[n]) throw new Error('rotas-fotos-tiktok: falta ' + n);
  const { EMPRESA, PREFIXO, json, lerChaveAdmin, validarSessao } = o, ROTA = PREFIXO + '/fotos-tiktok';
  let peca = null; const P = () => { if (!peca) { const id = require('./config-empresa').configCheckout(EMPRESA).id; peca = criarPeca({ empresa: id, dir: o.deps().CACHE_DIR, agora: o.agora, bling: o.bling || blingDa(id) }); } return peca; };
  return async function rota(req, res, p, method, urlObj) {
    if (p !== ROTA) return false;
    const D = o.deps() || {}, k = lerChaveAdmin(req, urlObj), s = validarSessao(req.headers && req.headers.cookie), daChave = !!process.env.ADMIN_KEY && k === process.env.ADMIN_KEY;
    if (!(daChave || (s && typeof D.ehAdmin === 'function' && D.ehAdmin(s)))) { json(res, 404, { error: 'not found' }); return true; }
    try {
      if (method === 'GET') { json(res, 200, { ok: true, empresa: EMPRESA, pendentes: P().pendentes() }); return true; }
      if (method !== 'POST') { json(res, 405, { ok: false, erro: 'só GET e POST' }); return true; }
      const csrf = daChave ? null : require('../http/acao-segura').recusaCsrf(req, method); if (csrf) { json(res, 403, { ok: false, erro: csrf }); return true; }
      let b = null; try { b = await D.readBody(req); if (typeof b === 'string') b = JSON.parse(b || '{}'); } catch (e) { b = null; }
      const id = String((b && b.id) || ''), acao = b && b.acao, ids = acao === 'conferir' && Array.isArray(b.ids) ? b.ids.map(String) : null;
      if (ids && ids.length <= 1000 && ids.every((x) => /^\d{1,20}$/.test(x))) { json(res, 200, Object.assign({ empresa: EMPRESA }, await P().conferir(ids))); return true; }
      if (!/^\d{1,20}$/.test(id) || (acao !== 'cortar' && acao !== 'devolver')) { json(res, 400, { ok: false, erro: 'mande a acao (cortar ou devolver) e o id do produto' }); return true; }
      json(res, 200, Object.assign({ empresa: EMPRESA }, await P()[acao](id, String(b.dono || '').slice(0, 60))));
    } catch (e) { console.error(`[fotos-tiktok ${EMPRESA}] ${msg(e)}`); json(res, 200, { ok: false, empresa: EMPRESA, erro: msg(e) }); }
    return true;
  };
}
module.exports = { criar, criarPeca, passada, iniciarVigia, MAX, GUARDA_MS, ARQ };
