'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/ml-atacado-envio.js — PREENCHER O PREÇO DE ATACADO MÍNIMO DE UM ANÚNCIO DO MERCADO LIVRE, NO CLIQUE DO DONO (27/12/2026; comando C6 de docs/NORTE-INDICADORES-ML.md).

   O dono, em 27/12: "O ideal seria todos anúncios terem o atacado recomendado preenchido" e "Faz enbtão o mínimo q o MLivre pede. Pq isso ajuda na relevância do anúncio. Se for prejuízo algo assim,
   deixa um alerta ao lado." É isso: o menor desconto que o ML aceita, um anúncio por clique, só na AMBTotal, nada sozinho. O PREJUÍZO NÃO TRAVA: a tela avisa ao lado do botão, e quem decide é ele.

   O TRILHO (o de lib/ml-preco-envio):
     1. A tela manda qual anúncio e as faixas que mostrava. Se não são as da leitura guardada, não vai.
     2. Confere AO VIVO: ativo, no mesmo preço da leitura, e o recomendado perguntado de novo. Se o ML agora pede desconto MAIOR do que ele viu, não vai: o aviso de prejuízo da tela já não vale.
     3. Lê a tabela de hoje (e a versão dela) e guarda no diário como era. Sem conseguir anotar, não envia. Envia UMA vez.
     4. Lê de novo e diz como ficou DE VERDADE.

   O QUE A DOCUMENTAÇÃO DO ML DIZ (developers.mercadolivre.com.br/pt_br/pxq-porcentaje-b2b, lida pela busca em 27/12: a página não abre daqui):
     · POST /items/{id}/prices/price-per-quantity { price_per_quantity: [{ type: 'discount_percentage', percentage, conditions: { context_restrictions, min_purchase_unit } }] }, com o cabeçalho x-version
       = o `version` do GET /items/{id}/prices. A lista SUBSTITUI a tabela: a faixa que não vai é apagada.
     · o anúncio que tem o atacado antigo, em valor fixo, recusa a porcentagem com 400; ?remove-absolute-pxq=true troca um pelo outro de uma vez.
     · até 5 faixas, o desconto cresce com a quantidade, e cada um tem que ser maior ou igual ao recomendado.
     · o desconto é porcentagem: muda o preço do anúncio (ou entra promoção), o atacado acompanha.
   O desconto por quantidade aberto a todo comprador (B2C) mora na mesma lista: anúncio que tem um não vai por aqui, senão seria apagado.
   DA PROPOSTA (28/12): sobre os 25 anúncios com atacado no prejuízo ele escreveu "Mas fik no prejuízo nao da nao". O Vendedor Piloto passa a propor a troca (e o preenchimento de quem está sem), com o botão na linha
   e no "Mudar vários", que ele já usa no preço: `naProposta` e `comecarDaProposta`. O caminho é o mesmo `comecar`, um por vez, só no clique dele.
   `ML_ATACADO_ENVIO=desligada` no Render desliga na hora, sem deploy.
   ═════════════════════════════════════════════════════════════════════ */
const path = require('path'), crypto = require('crypto');
const PE = require('./ml-promocoes-envio'), REC = require('./ml-atacado-recomendado'), LEITURA = require('./ml-anuncios-leitura'), EMPRESAS = require('./empresas'), { transporteML } = require('./ads-coleta'), { comPrazo } = require('./checkout/com-prazo');

const AUTORIZADAS = ['ambtotal'];                 /* empresa nova só com o sim do dono, escrito no norte */
const PASTA = path.join('agentes-preco', 'atacado-envio'), API = 'https://api.mercadolibre.com', ITEM = /^MLB\d{5,15}$/, PRAZO_MS = 25000, ESPERAS = [1500, 4000, 10000, 20000], VELHA_MS = 3 * 86400000, B2B = ['channel_marketplace', 'user_type_business'];
const R = (v) => 'R$ ' + v.toFixed(2).replace('.', ',');
function autorizada(empresa) { const c = empresa ? EMPRESAS.canonico(String(empresa)) : null; return !!c && AUTORIZADAS.includes(c) && process.env.ML_ATACADO_ENVIO !== 'desligada'; }
const agoraDe = (o) => (o.agora == null ? Date.now() : o.agora);

const _envios = new Map(), _mudando = new Set();
const historico = (CACHE_DIR) => PE.lerDiario(CACHE_DIR, PASTA, (e) => (_envios.get(e) || {}).rodando);
/** As faixas em texto, como a tela manda de volta: "2:4.35,5:8.07" */
const texto = (faixas) => faixas.map((f) => f.min + ':' + f.pct).join(',');

/** A foto dos anúncios com o que o botão já mudou depois dela: o atacado (e o recomendado) do anúncio confirmado passam a ser as faixas que foram, com as tarifas delas. Sem isso ele seguia em "Sem atacado", e a
    tela mostrava preço que não é o de lá (Codex #2236). Não grava: a próxima leitura traz do ML. */
function comFeitos(foto, CACHE_DIR) {
  let h; try { h = historico(CACHE_DIR); } catch (e) { return foto; }
  const f = Object.assign({}, foto, { atacado: Object.assign({}, foto.atacado), recomendado: Object.assign({}, foto.recomendado), tarifas: Object.assign({}, foto.tarifas) }), vistos = new Set(); let mudou = false;
  for (const x of h) {
    if (Date.parse(x.em) <= Date.parse(foto.lido_em) || vistos.has(x.anuncio)) continue; if (x.resultado !== 'confirmado') continue;   /* a tentativa que falhou depois não desfaz a que entrou */
    vistos.add(x.anuncio); const a = foto.anuncios.find((y) => y.id === x.anuncio); if (!a || !Array.isArray(x.faixas)) continue; mudou = true;
    f.atacado[a.id] = x.faixas.map((y) => ({ min: y.min, preco: y.preco, conferido: true })); f.recomendado[a.id] = x.faixas; Object.assign(f.tarifas, x.tarifas || {});
  }
  return mudou && foto.atacado && foto.recomendado ? f : foto;
}
/* o atacado que está lá é o recomendado? (o preço de cada faixa vem arredondado) */
const noMinimo = (at, rec) => at.length === rec.length && rec.every((f, i) => at[i].min === f.min && at[i].preco != null && Math.abs(at[i].preco - f.preco) < 0.025);
/** Põe em cada linha da aba Margem: `preencher` (as faixas do botão, ou null), `preenchido` (a última tentativa depois da leitura) e `no_minimo` (já está no recomendado).
    O botão é pra quem está sem atacado e pra quem tem um que dá prejuízo; o atacado que dá lucro fica como está. Diário ilegível = não se sabe, e o botão não aparece. */
function naTela(linhas, o) {
  let h = null; try { h = historico(o.CACHE_DIR).filter((x) => !(Date.parse(x.em) <= Date.parse(o.lido_em))); } catch (e) { h = null; }
  for (const x of linhas) {
    if (!x.recomendado || !x.recomendado.length || !x.atacado) continue;
    const u = (h && h.find((y) => y.anuncio === x.anuncio)) || null; x.no_minimo = noMinimo(x.atacado, x.recomendado);
    x.preenchido = u ? { em: u.em, resultado: u.resultado, motivo: u.motivo || null } : null;
    x.preencher = h && autorizada(o.empresa) && !x.no_minimo && (!x.atacado.length || x.atacado.some((f) => f.prejuizo)) ? texto(x.recomendado) : null;
  }
}

/** Põe em cada proposta de atacado (lib/vendedor-simulacao): `atacado_fazer` (as faixas do botão, ou null) e `mudanca` (como ficou). Só as faixas que a proposta mostrou, no preço que ela mostrou; o que já está no
    mínimo não tem botão; o que ele discordou ou sugeriu outra coisa, também não. Diário ilegível = não se sabe, e o botão não aparece */
function naProposta(propostas, o) {
  const minhas = propostas.filter((p) => p.tipo === 'atacado'); if (!minhas.length) return;
  let h = null; try { h = historico(o.CACHE_DIR); } catch (e) { h = null; }
  const lida = LEITURA.estado(o.CACHE_DIR).foto, foto = lida && comFeitos(lida, o.CACHE_DIR);
  for (const p of minhas) {
    p.atacado_fazer = null; const a = foto && foto.anuncios.find((x) => x.id === p.anuncio); if (!a || !h) continue;
    const l = h.filter((x) => x.anuncio === a.id && !(Date.parse(x.em) <= Date.parse(lida.lido_em))), rec = (foto.recomendado || {})[a.id] || [], at = (foto.atacado || {})[a.id], ja = !!at && rec.length > 0 && noMinimo(at, rec), u = (ja && l.find((x) => x.resultado === 'confirmado')) || l[0] || null;
    if (ja) p.mudanca = { em: u ? u.em : lida.lido_em, preco: null, resultado: 'atacado', motivo: u && u.resultado === 'confirmado' ? u.motivo || null : null };
    else if (u) p.mudanca = { em: u.em, preco: null, resultado: u.resultado, motivo: u.motivo || null };
    if (!ja && at && autorizada(o.empresa) && ['sim', null].includes(p.resposta) && a.preco === p.de && texto(rec) === p.faixas) p.atacado_fazer = p.faixas;
  }
}

/* a tabela de atacado do anúncio AGORA → { versao, pct: [{ min, pct }], fixas: [{ min, preco }], abertas } */
function tabelaDe(c) {
  if (!c || !Number.isInteger(c.version)) throw new Error('o Mercado Livre não disse a versão dos preços deste anúncio');
  const t = { versao: c.version, pct: [], fixas: [], abertas: 0 }, onde = (x) => (x && x.conditions && Array.isArray(x.conditions.context_restrictions) ? x.conditions.context_restrictions : []), min = (x) => x && x.conditions && x.conditions.min_purchase_unit;
  for (const x of Array.isArray(c.price_per_quantity) ? c.price_per_quantity : []) { if (onde(x).includes('user_type_business')) t.pct.push({ min: min(x), pct: x.percentage }); else t.abertas++; }
  for (const x of Array.isArray(c.prices) ? c.prices : []) if (x && x.type === 'standard' && min(x) != null) { if (onde(x).includes('user_type_business')) t.fixas.push({ min: min(x), preco: x.amount }); else t.abertas++; }
  t.pct.sort((a, b) => a.min - b.min); return t;
}
const igual = (t, faixas) => !t.fixas.length && t.pct.length === faixas.length && faixas.every((f, i) => t.pct[i].min === f.min && Math.abs(t.pct[i].pct - f.pct) < 0.005);

function leitor(o) {
  const get = transporteML({ garantirTokenML: o.garantirTokenML, fetch: o.fetch, dorme: o.dorme, pausaMs: o.pausaMs });
  const pedir = async (caminho, cabecalhos) => { const r = await get({ metodo: 'GET', url: API + caminho, cabecalhos }); if (r.status !== 200 || !r.body || typeof r.body !== 'object') throw new Error('o Mercado Livre respondeu ' + (r.status == null ? 'fora do prazo' : r.status)); return r.body; };
  return { pedir, tabela: async (id) => tabelaDe(await pedir('/items/' + id + '/prices?display_version=true', { 'show-all-prices': 'true' })) };
}
/* a chamada que escreve: só este caminho, uma vez, com prazo. Nunca falha: → { status | null, corpo } */
async function escreve(o, token, id, faixas, t) {
  if (!ITEM.test(id) || !faixas.length || faixas.length > 5 || !faixas.every((f, i) => Number.isInteger(f.min) && f.min >= 2 && f.pct > 0 && f.pct < 100 && (!i || (f.min > faixas[i - 1].min && f.pct > faixas[i - 1].pct)))) return { status: 400, corpo: { message: 'fora do formato' } };
  const corpo = { price_per_quantity: faixas.map((f) => ({ type: 'discount_percentage', percentage: f.pct, conditions: { context_restrictions: B2B, min_purchase_unit: f.min } })) };
  try {
    return await comPrazo(o.prazoMs || PRAZO_MS, async (sinal) => {
      const r = await o.fetch(API + '/items/' + id + '/prices/price-per-quantity' + (t.fixas.length ? '?remove-absolute-pxq=true' : ''), { method: 'POST', signal: sinal, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'x-version': String(t.versao) }, body: JSON.stringify(corpo) });
      let c = null; try { c = await r.json(); } catch (e) { c = null; } return { status: r.status, corpo: c };
    }, () => ({ status: null, corpo: null }));
  } catch (e) { return { status: null, corpo: null }; }   /* caiu no meio: não se sabe se chegou */
}

/** Começa. → { ok: true, envio } | { ok: false, status, erro }. o: { empresa, CACHE_DIR, anuncio, faixas (o texto que a tela mostrava), quem, garantirTokenML, fetch, dorme?, pausaMs?, agora? } */
function comecar(o) {
  const nao = (status, erro) => ({ ok: false, status, erro }), pasta = path.resolve(o.CACHE_DIR); if (!autorizada(o.empresa)) return nao(403, 'preencher o atacado está desligado ou não está liberado pra esta empresa');
  if (_mudando.has(pasta)) return nao(409, 'já tem um atacado sendo preenchido: espere ele acabar');
  const foto = LEITURA.estado(o.CACHE_DIR).foto, a = foto && foto.anuncios.find((x) => x.id === o.anuncio), rec = a && (foto.recomendado || {})[a.id];
  if (!rec || !rec.length || texto(rec) !== o.faixas) return nao(409, 'o recomendado deste anúncio mudou: atualize a página');
  if (!(agoraDe(o) - Date.parse(foto.lido_em) <= VELHA_MS)) return nao(409, 'a leitura dos anúncios é antiga: clique em Ler agora');
  const envio = crypto.randomBytes(12).toString('hex'), st = { rodando: true, anuncio: a.id, resultado: 'conferindo', motivo: null }, linha = { envio, anuncio: a.id, titulo: a.titulo, preco: a.preco, faixas: rec, quem: o.quem || null };
  for (const k of _envios.keys()) if (_envios.size > 50 && !_envios.get(k).rodando) _envios.delete(k);
  _mudando.add(pasta); _envios.set(envio, st);
  st.fim = preencher(o, a, rec, linha, st).catch((e) => (st.resultado === 'enviando' ? fica(o, linha, st, 'nao_confirmado', 'parou no meio: confira no Mercado Livre') : fica(o, linha, st, 'nao_enviado', 'nada foi enviado: ' + String((e && e.message) || e).slice(0, 160)))).finally(() => { st.rodando = false; _mudando.delete(pasta); });
  return { ok: true, envio };
}
/** O clique na proposta: concorda e começa. o: o de `comecar`, com { chave, de, readJson } no lugar de { anuncio, faixas }: os dois vêm da proposta guardada, nunca da tela */
function comecarDaProposta(o) {
  const nao = (status, erro) => ({ ok: false, status, erro }), V = require('./vendedor-simulacao'); if (!autorizada(o.empresa)) return nao(403, 'preencher o atacado está desligado ou não está liberado pra esta empresa');
  if (_mudando.has(path.resolve(o.CACHE_DIR))) return nao(409, 'já tem um atacado sendo preenchido: espere ele acabar');
  const p = V.paraTela(o).propostas.find((x) => x.tipo === 'atacado' && x.chave === o.chave && x.de === o.de); if (!p || !p.atacado_fazer) return nao(409, 'esta proposta mudou: atualize a página');
  if (!p.resposta) try { V.responder(Object.assign({}, o, { para: p.para, resposta: 'sim' })); } catch (e) { return nao(e.status || 500, e.status ? e.message : 'não consegui guardar a sua resposta: nada foi enviado'); }
  return comecar(Object.assign({}, o, { anuncio: p.anuncio, faixas: p.atacado_fazer }));
}
/* como terminou, na memória e no diário. O diário aqui é a melhor tentativa: o "enviando" já está lá quando algo foi mandado */
function fica(o, linha, st, resultado, motivo, mais) { st.resultado = resultado; st.motivo = motivo || null; try { PE.anotar(o.CACHE_DIR, agoraDe(o), Object.assign({}, linha, { resultado, motivo: st.motivo }, mais), PASTA); } catch (e) { console.error('[atacado no ML] não anotei como terminou:', e && e.message); } }
/* o ML pode ter baixado o recomendado: a tarifa do preço que vai, se a foto não tem. Não veio, a tela diz que falta (e o preenchimento segue) */
async function tarifasNovas(o, a, faixas) {
  const foto = LEITURA.estado(o.CACHE_DIR).foto, f = { site: foto.site, tarifas: Object.assign({}, foto.tarifas) }, get = transporteML({ garantirTokenML: o.garantirTokenML, fetch: o.fetch, dorme: o.dorme, pausaMs: o.pausaMs });
  try { for (const x of faixas) await require('./ml-tarifas-do-preco-novo').umaTarifa({ get, foto: f, a, preco: x.preco, conta: () => {} }); } catch (e) { /* fica sem */ }
  return Object.fromEntries(Object.entries(f.tarifas).filter(([k]) => !(k in foto.tarifas)));
}
async function preencher(o, a, rec, linha, st) {
  const espera = o.dorme || ((ms) => new Promise((y) => setTimeout(y, ms))), fim = (resultado, motivo, mais) => fica(o, linha, st, resultado, motivo, mais), L = leitor(o);
  const x = await L.pedir('/items/' + a.id + '?attributes=id,status'), v = await L.pedir('/items/' + a.id + '/sale_price?context=channel_marketplace');
  if (x.id !== a.id) throw new Error('o Mercado Livre respondeu outro anúncio');
  if (x.status !== 'active') return fim('nao_enviado', 'o anúncio não está ativo no Mercado Livre');
  if (v.amount !== a.preco) return fim('nao_enviado', 'o preço dele mudou no Mercado Livre' + (v.amount > 0 ? ' (' + R(v.amount) + ')' : '') + ': clique em Ler agora');
  const t = await L.tabela(a.id);
  if (t.abertas) return fim('nao_enviado', 'ele tem desconto por quantidade pra todo comprador: mude pelo Mercado Livre');
  const token = await PE.pegarToken(o); if (!token) return fim('nao_enviado', 'o Mercado Livre não liberou o acesso agora');
  const q = await REC.perguntar(o, token, a.id, REC.cheioDe(a)); if (q.status === 204) return fim('nao_enviado', 'o Mercado Livre não recomenda mais atacado neste anúncio'); if (q.status !== 200) throw new Error('o Mercado Livre não disse o recomendado agora (' + (q.status == null ? 'sem resposta' : q.status) + ')');
  const ja = REC.faixasDe(q.corpo, a.preco, REC.cheioDe(a)); if (ja.length !== rec.length || !ja.every((f, i) => f.min === rec[i].min && f.pct <= rec[i].pct)) return fim('nao_enviado', 'o Mercado Livre agora recomenda outro desconto: clique em Ler agora');
  linha.faixas = ja; linha.tarifas = await tarifasNovas(o, a, ja);
  if (igual(t, ja)) return fim('confirmado', 'já estava no mínimo');
  /* anota ANTES, com a tabela de como era; se não conseguiu, lança daqui e nada vai */
  PE.anotar(o.CACHE_DIR, agoraDe(o), Object.assign({}, linha, { resultado: 'enviando', motivo: null, era: { pct: t.pct, fixas: t.fixas } }), PASTA); st.resultado = 'enviando';
  const r = await escreve(o, token, a.id, ja, t), foi = r.status >= 200 && r.status < 300;
  if (r.status >= 400 && r.status < 500 && ![408, 429].includes(r.status)) return fim('recusado', PE.recusaDoML(r));
  let leu = false; for (const ms of ESPERAS) { await espera(ms); let d; try { d = await L.tabela(a.id); } catch (e) { continue; } leu = true; if (igual(d, ja)) return fim('confirmado', ja.map((f) => f.min + ' un. a ' + R(f.preco)).join(', ')); }
  return fim('nao_confirmado', (foi ? 'o Mercado Livre aceitou, mas ' : 'o Mercado Livre ' + (r.status == null ? 'não respondeu' : 'respondeu ' + r.status) + ', e ') + (leu ? 'o atacado ainda não aparece lá como deveria' : 'não deu pra conferir') + ': confira no Mercado Livre');
}
function andamento(envio) { const s = _envios.get(String(envio || '')); return s ? { rodando: s.rodando, anuncio: s.anuncio, resultado: s.resultado, motivo: s.motivo } : null; }

module.exports = { autorizada, naTela, naProposta, comFeitos, comecar, comecarDaProposta, andamento, historico, texto, tabelaDe, AUTORIZADAS, PASTA, _fim: (e) => (_envios.get(e) || {}).fim };
