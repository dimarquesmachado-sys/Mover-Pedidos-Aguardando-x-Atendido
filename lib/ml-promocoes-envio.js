'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/ml-promocoes-envio.js — COLOCAR E TIRAR ANÚNCIO DE PROMOÇÃO DO MERCADO LIVRE (26/12/2026; comando C4 de docs/NORTE-INDICADORES-ML.md).

   É a 1ª peça dos agentes que ESCREVE no Mercado Livre. O dono autorizou em 25/12/2026, só na AMBTotal: "Você autoriza o painel a colocar e tirar anúncios
   da AMBTotal em promoções do Mercado Livre, sempre com a sua revisão e o seu clique antes de cada envio?" — "ok".

   O TRILHO (nenhum passo se pula):
     1. A REVISÃO (lib/ml-promocoes-margem) confere ao vivo e fica guardada AQUI, no servidor, com um número. Vale VALE_MS e UMA vez.
     2. O CLIQUE manda só o número: a tela não consegue mandar outro preço nem outro anúncio além dos que o dono viu.
     3. Na hora de enviar, confere TUDO de novo: o que mudou (saiu da promoção, sobra menos que o mostrado, ficou abaixo da mínima) não vai.
     4. Um por vez, com pausa. Antes de cada um, o DIÁRIO anota "enviando"; depois, o resultado. Sem conseguir anotar, não envia.
     5. No fim, lê a promoção e diz como cada anúncio ficou DE VERDADE.
   O 1º envio que dá certo é de UM anúncio: enquanto a empresa não tiver um confirmado no diário, a revisão com mais de um não envia.

   "NÃO SEI" NÃO É "NÃO FOI": sem resposta, 429 ou 5xx, o ML pode ter aceitado. O envio PARA, não repete nada sozinho, e a leitura do passo 5 decide; se ela
   também não responder, fica "não confirmado" e o dono confere no ML.

   O QUE A DOCUMENTAÇÃO DO ML DIZ (campanhas tradicionais e do vendedor, lida em 25 e 26/12):
     colocar: POST   /seller-promotions/items/{id}?app_version=v2   { promotion_id, promotion_type, deal_price }
     tirar:   DELETE /seller-promotions/items/{id}?promotion_type=…&promotion_id=…&app_version=v2
   Só os tipos de TIPOS: relâmpago pede estoque reservado e as que o ML paga pedem o número da oferta; cada um entra com o PR dele.
   `ML_PROMOCOES_ENVIO=desligada` no Render desliga o envio na hora, sem deploy.
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const MARGEM = require('./ml-promocoes-margem'), EMPRESAS = require('./empresas'), { comPrazo } = require('./checkout/com-prazo');

const AUTORIZADAS = ['ambtotal'];                 /* empresa nova só com o sim do dono, escrito no norte */
const TIPOS = ['DEAL', 'SELLER_CAMPAIGN'];
const VALE_MS = 10 * 60000, PRAZO_MS = 25000, PAUSA_MS = 700, PASTA = path.join('agentes-preco', 'promocoes-envio');
const API = 'https://api.mercadolibre.com/seller-promotions/items/', ITEM = /^MLB\d{5,15}$/, PROMO = /^[A-Z0-9-]{3,40}$/;
const mesSP = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 7);
const canon = (e) => (e ? EMPRESAS.canonico(String(e)) : null);
function autorizada(empresa) { const c = canon(empresa); return !!c && AUTORIZADAS.includes(c) && process.env.ML_PROMOCOES_ENVIO !== 'desligada'; }

/* ── o diário: uma linha por passo, nunca reescrito ── */
function anotar(CACHE_DIR, agora, x) {
  const a = path.join(CACHE_DIR, PASTA, mesSP(agora) + '.jsonl'); fs.mkdirSync(path.dirname(a), { recursive: true });
  const fd = fs.openSync(a, 'a'); try { fs.writeSync(fd, JSON.stringify(Object.assign({ em: new Date(agora).toISOString() }, x)) + '\n'); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}
/** O último estado de cada envio, do mais novo pro mais velho: { em, envio, acao, promo, promo_nome, anuncio, titulo, de, para, sobra, quem, resultado, motivo } */
function historico(CACHE_DIR) {
  const dir = path.join(CACHE_DIR, PASTA), m = new Map(); let l = []; try { l = fs.readdirSync(dir).filter((f) => /^\d{4}-\d{2}\.jsonl$/.test(f)).sort(); } catch (e) { l = []; }
  for (const f of l) for (const t of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) { if (!t) continue; let x; try { x = JSON.parse(t); } catch (e) { continue; } if (x && x.envio && x.anuncio) { const k = x.envio + '|' + x.anuncio, v = m.get(k); m.delete(k); m.set(k, Object.assign({}, v, x)); } }
  /* o que ficou no meio (o serviço reiniciou durante o envio) não se sabe como terminou */
  return [...m.values()].reverse().map((x) => (['enviando', 'enviado'].includes(x.resultado) && !(_envios.get(x.envio) || {}).rodando ? Object.assign({}, x, { resultado: 'nao_confirmado', motivo: 'o sistema reiniciou no meio do envio: confira no Mercado Livre' }) : x));
}
/** A lista de uma promoção (a foto da madrugada) com o que já foi enviado depois dela, e os últimos envios. */
function comEnvios(L, CACHE_DIR) {
  const h = historico(CACHE_DIR), meus = h.filter((x) => x.promo === L.promocao.id), feito = new Map();
  for (const x of meus) if (!feito.has(x.anuncio) && x.resultado === 'confirmado' && x.em > String(L.lido_em || '')) feito.set(x.anuncio, x);
  const itens = L.itens.map((i) => { const x = feito.get(i.anuncio); return !x ? i : x.acao === 'sair' ? Object.assign({}, i, { situacao: 'saiu', livre: false }) : Object.assign({}, i, { situacao: x.ficou === 'pending' ? 'vai' : 'dentro', livre: false, min: null, max: null, preco: x.para, conta: i.preco === x.para ? i.conta : null }); });
  return Object.assign({}, L, { itens, envios: meus.slice(0, 20).map(({ em, acao, anuncio, titulo, de, para, resultado, motivo, quem }) => ({ em, acao, anuncio, titulo, de, para, resultado, motivo, quem })) });
}
const jaDeuCerto = (CACHE_DIR) => historico(CACHE_DIR).some((x) => x.resultado === 'confirmado');

/* ── as revisões guardadas (na memória: o deploy no meio derruba a revisão, e o dono revisa de novo) ── */
const _revisoes = new Map();   /* número → { empresa, pasta, acao, r, ate } */
const _envios = new Map();     /* número → { rodando, itens, fim, erro } */
const _enviando = new Set();   /* pasta */
/** Guarda a revisão e diz se pode enviar → { revisao: número | null, pode, motivo, quantos } */
function guardar(o) {
  const agora = o.agora == null ? Date.now() : o.agora, bons = o.r.itens.filter((x) => !x.impede.length), nao = (motivo) => ({ revisao: null, pode: false, motivo, quantos: bons.length });
  for (const [k, v] of _revisoes) if (v.ate <= agora) _revisoes.delete(k);
  for (const k of _envios.keys()) if (_envios.size > 50 && !_envios.get(k).rodando) _envios.delete(k);
  if (!autorizada(o.empresa)) return nao(AUTORIZADAS.includes(canon(o.empresa)) ? 'o envio está desligado no servidor' : 'o envio ainda não está liberado pra esta empresa');
  if (!TIPOS.includes(o.r.promocao.tipo)) return nao('este tipo de promoção ainda não é enviado por aqui: entre por ela no Mercado Livre');
  if (!bons.length) return nao('nenhum anúncio desta revisão pode ' + (o.acao === 'sair' ? 'sair' : 'entrar'));
  if (bons.length > 1 && !jaDeuCerto(o.CACHE_DIR)) return nao('o primeiro envio é de 1 anúncio só: volte, deixe um marcado e revise de novo');
  const n = crypto.randomBytes(12).toString('hex'); _revisoes.set(n, { empresa: canon(o.empresa), pasta: path.resolve(o.CACHE_DIR), acao: o.acao, r: Object.assign({}, o.r, { itens: bons }), ate: agora + VALE_MS });
  return { revisao: n, pode: true, motivo: null, quantos: bons.length };
}

/* a chamada que escreve: só estes dois caminhos, uma vez, com prazo. → { status | null, corpo } */
function escritor(o) {
  const dorme = o.dorme || ((ms) => new Promise((r) => setTimeout(r, ms))); let n = 0;
  return async (metodo, anuncio, promo, preco) => {
    if (!ITEM.test(anuncio) || !PROMO.test(promo.id) || !TIPOS.includes(promo.tipo) || !['POST', 'DELETE'].includes(metodo) || (metodo === 'POST' && !(preco > 0))) throw new Error('envio fora do formato');
    const token = await o.garantirTokenML(); if (!token || typeof token !== 'string') return { status: 401, corpo: null };
    if (n++) await dorme(o.pausaMs == null ? PAUSA_MS : o.pausaMs);
    const url = API + anuncio + '?app_version=v2' + (metodo === 'DELETE' ? '&promotion_type=' + promo.tipo + '&promotion_id=' + encodeURIComponent(promo.id) : '');
    try {
      return await comPrazo(o.prazoMs || PRAZO_MS, async (sinal) => {
        const r = await o.fetch(url, Object.assign({ method: metodo, signal: sinal, headers: Object.assign({ Authorization: 'Bearer ' + token }, metodo === 'POST' ? { 'Content-Type': 'application/json' } : {}) }, metodo === 'POST' ? { body: JSON.stringify({ promotion_id: promo.id, promotion_type: promo.tipo, deal_price: preco }) } : {}));
        let corpo = null; try { corpo = await r.json(); } catch (e) { corpo = null; } return { status: r.status, corpo };
      }, () => ({ status: null, corpo: null }));
    } catch (e) { return { status: null, corpo: null }; }   /* caiu no meio: não se sabe se chegou */
  };
}
const recusaDoML = (r) => { const c = r.corpo || {}, t = [c.message, c.error].concat((Array.isArray(c.cause) ? c.cause : []).map((x) => x && (x.error_message || x.message))).find((x) => typeof x === 'string' && x.trim()); return 'o Mercado Livre recusou (' + r.status + (t ? ': ' + t.replace(/\s+/g, ' ').slice(0, 160) : '') + ')'; };

/** Começa o envio de uma revisão. → { ok: true, envio } | { ok: false, status, erro }. O andamento: `andamento(envio)`. o: { empresa, CACHE_DIR, readJson, revisao, quem, garantirTokenML, fetch, dorme?, pausaMs?, agora? } */
function comecar(o) {
  const agora = () => (o.agora == null ? Date.now() : o.agora), v = _revisoes.get(String(o.revisao || '')), pasta = path.resolve(o.CACHE_DIR), nao = (status, erro) => ({ ok: false, status, erro });
  if (!autorizada(o.empresa)) return nao(403, 'o envio está desligado ou não está liberado pra esta empresa');
  if (!v || v.empresa !== canon(o.empresa) || v.pasta !== pasta || v.ate <= agora()) return nao(410, 'esta revisão venceu ou já foi enviada: revise de novo');
  if (_enviando.has(pasta)) return nao(409, 'já tem um envio em andamento: espere ele acabar');
  _revisoes.delete(o.revisao); _enviando.add(pasta);   /* uma vez só */
  const envio = o.revisao, st = { rodando: true, acao: v.acao, promocao: v.r.promocao, itens: v.r.itens.map((x) => ({ anuncio: x.anuncio, titulo: x.titulo, preco: x.preco, resultado: 'esperando', motivo: null })), erro: null }; _envios.set(envio, st);
  st.fim = enviar(o, v, envio, st, agora).catch((e) => { st.erro = String((e && e.message) || e).slice(0, 200); for (const s of st.itens) if (s.resultado === 'esperando') s.resultado = 'nao_enviado'; }).finally(() => { st.rodando = false; _enviando.delete(pasta); });
  return { ok: true, envio };
}
async function enviar(o, v, envio, st, agora) {
  const p = v.r.promocao, sair = v.acao === 'sair', escreve = escritor(o), base = { empresa: o.empresa, CACHE_DIR: o.CACHE_DIR, readJson: o.readJson, promo: p.id, garantirTokenML: o.garantirTokenML, fetch: o.fetch, dorme: o.dorme, agora: o.agora, env: o.env };
  const por = (l, id) => l.find((x) => x.anuncio === id), quais = v.r.itens.map((x) => ({ anuncio: x.anuncio, preco: x.preco }));
  /* tudo de novo, agora */
  const R = await (sair ? MARGEM.revisarSaida(Object.assign({ itens: quais.map((x) => x.anuncio) }, base)) : MARGEM.revisar(Object.assign({ itens: quais }, base)));
  let parou = null; const tentados = [];
  for (const q of v.r.itens) {
    const s = por(st.itens, q.anuncio), x = por(R.itens, q.anuncio), diz = (resultado, motivo) => { s.resultado = resultado; s.motivo = motivo || null; };
    if (parou) { diz('nao_enviado', 'parei antes dele: ' + parou); continue; }
    if (!x || x.impede.length) { diz('nao_enviado', 'mudou desde a revisão: ' + (x ? x.impede.join('; ') : 'não respondeu')); continue; }
    if (!sair && x.conta.sobra < q.conta.sobra - 0.01) { diz('nao_enviado', 'agora sobra menos do que você viu na revisão: revise de novo'); continue; }
    const linha = { envio, acao: v.acao, promo: p.id, promo_tipo: p.tipo, promo_nome: p.nome, anuncio: q.anuncio, titulo: q.titulo, de: q.preco_hoje, para: q.preco, sobra: sair ? null : x.conta.sobra, quem: o.quem || null };
    try { anotar(o.CACHE_DIR, agora(), Object.assign({ resultado: 'enviando', motivo: null }, linha)); } catch (e) { parou = 'não consegui anotar no registro'; diz('nao_enviado', parou); continue; }
    diz('enviando'); const r = await escreve(sair ? 'DELETE' : 'POST', q.anuncio, p, q.preco); tentados.push({ s, linha });
    if (r.status >= 200 && r.status < 300) diz('enviado');
    else if (r.status >= 400 && r.status < 500 && ![408, 429].includes(r.status)) { diz('recusado', recusaDoML(r)); if ([401, 403].includes(r.status)) parou = 'o Mercado Livre não aceitou o acesso'; }
    else { diz('nao_confirmado', 'o Mercado Livre ' + (r.status == null ? 'não respondeu' : 'respondeu ' + r.status)); parou = 'o anterior ficou sem resposta'; }
    try { anotar(o.CACHE_DIR, agora(), { envio, anuncio: q.anuncio, resultado: s.resultado, motivo: s.motivo }); } catch (e) { parou = parou || 'não consegui anotar no registro'; }
  }
  /* como ficou de verdade: a recusa é conclusiva; o aceito e o sem resposta, quem diz é a promoção */
  const duvida = tentados.filter((t) => t.s.resultado !== 'recusado'); if (!duvida.length) return;
  let ve = null; for (const espera of [1500, 4000]) { await (o.dorme || ((ms) => new Promise((y) => setTimeout(y, ms))))(espera); try { ve = await MARGEM.estadoNaPromocao(Object.assign({ itens: duvida.map((t) => t.linha.anuncio) }, base)); } catch (e) { ve = ve || null; continue; } if (duvida.every((t) => certo(ve.get(t.linha.anuncio), sair, t.linha.para))) break; }
  for (const t of duvida) {
    const x = ve && ve.get(t.linha.anuncio), foi = certo(x, sair, t.linha.para);
    if (foi) { t.s.resultado = 'confirmado'; t.s.motivo = sair ? 'saiu da promoção' : x.status === 'pending' ? 'vai entrar quando a promoção começar' : 'está na promoção'; }
    else { const aceito = t.s.resultado === 'enviado'; t.s.resultado = 'nao_confirmado'; t.s.motivo = (aceito ? 'o Mercado Livre aceitou, mas ' : (t.s.motivo || 'sem resposta') + ', e ') + (ve ? 'na promoção ele aparece ' + comoEsta(x) : 'não deu pra conferir') + ': confira no Mercado Livre'; }
    try { anotar(o.CACHE_DIR, agora(), { envio, anuncio: t.linha.anuncio, resultado: t.s.resultado, motivo: t.s.motivo, ficou: x ? x.status : null }); } catch (e) { /* o "enviado" já está anotado */ }
  }
}
const comoEsta = (x) => (!x ? 'fora dela' : { candidate: 'só como convidado', started: 'dentro' + (x.price > 0 ? ' a R$ ' + x.price.toFixed(2).replace('.', ',') : ''), pending: 'com entrada marcada' }[x.status] || 'em outra situação');
/* entrou: dentro (ou com entrada marcada) NO PREÇO enviado. saiu: não está mais dentro */
function certo(x, sair, preco) { const dentro = !!x && ['started', 'pending'].includes(x.status); return sair ? !dentro : dentro && Math.abs(Number(x.price) - preco) < 0.01; }
function andamento(envio) { const s = _envios.get(String(envio || '')); return s ? { rodando: s.rodando, acao: s.acao, promocao: s.promocao, itens: s.itens, erro: s.erro } : null; }

module.exports = { comEnvios, autorizada, guardar, comecar, andamento, historico, jaDeuCerto, AUTORIZADAS, TIPOS, VALE_MS, PASTA, _fim: (e) => (_envios.get(e) || {}).fim };
