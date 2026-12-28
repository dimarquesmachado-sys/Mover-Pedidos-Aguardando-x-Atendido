'use strict';
/* lib/checkout/shopee-envio.js — 28/12/2026 (auditoria do Codex, fichas A276 e A281, o lado do Mover): COMO ESTÁ O ENVIO DA SHOPEE DESTA EMPRESA.

   Quem sobe a nota e organiza o envio na Shopee é o serviço da Shopee (o outro Render). Desde 28/12 ele segura o pedido quando não tem certeza
   (a nota que está lá não é a da venda, dois pedidos no Bling com o mesmo número, mais de um volume), e diz o que travou em GET /estado-ciclo. Sem
   alguém lendo, o pedido ficava parado até o dono dar por falta. Aqui o Mover lê: a faixa do admin (rotas-shopee-envio) e o conector.

   Uma leitura por endereço vale pras empresas todas (5 min; 1 min quando falhou), e pedidos ao mesmo tempo dividem a mesma. O serviço que ainda não
   tem a rota (404) não vira aviso; o que não responde só vira depois de 10 min falhando (um deploy dele leva 2 ou 3). Só leitura. */
const fetchPadrao = (...a) => require('node-fetch')(...a);
const VALE_MS = 5 * 60000, FALHA_MS = 60000, CALADO_MS = 10 * 60000, PRAZO_MS = 12000;

function criarLeitor({ fetch = fetchPadrao, agora = () => Date.now() } = {}) {
  const guardado = new Map(), emVoo = new Map(), falhando = new Map();   // chave = o endereço
  async function buscar(url, chave) {
    let r;
    try { r = await fetch(url.replace(/\/+$/, '') + '/estado-ciclo', { headers: { 'x-internal-key': chave }, timeout: PRAZO_MS }); }
    catch (e) { return { tipo: 'sem_resposta', motivo: 'não respondeu' }; }   // (o texto do erro de rede leva o endereço: não sai)
    if (r.status === 404) return { tipo: 'sem_rota' };
    if (r.status === 401 || r.status === 403) return { tipo: 'chave', motivo: 'recusou a chave' };
    let j = null; try { j = await r.json(); } catch (e) { j = null; }
    if (!r.ok || !j || j.ok !== true || !Array.isArray(j.lojas)) return { tipo: 'sem_resposta', motivo: 'HTTP ' + r.status };
    return { tipo: 'ok', em: j.em || null, lojas: j.lojas };
  }
  /* → { tipo: 'ok', em, lojas } | { tipo: 'sem_rota' } | { tipo: 'chave' | 'sem_resposta', motivo, desde } */
  function estado(url, chave) {
    const g = guardado.get(url);
    if (g && agora() - g.ts < (g.val.tipo === 'ok' || g.val.tipo === 'sem_rota' ? VALE_MS : FALHA_MS)) return Promise.resolve(g.val);
    if (!emVoo.has(url)) emVoo.set(url, buscar(url, chave).then((val) => {
      if (val.tipo === 'ok' || val.tipo === 'sem_rota') falhando.delete(url);
      else { if (!falhando.has(url)) falhando.set(url, agora()); val.desde = falhando.get(url); }
      guardado.set(url, { ts: agora(), val }); emVoo.delete(url); return val;
    }, (e) => { emVoo.delete(url); throw e; }));
    return emVoo.get(url);
  }
  return { estado };
}
const _doProcesso = criarLeitor();

const texto = (v, n) => String(v == null ? '' : v).slice(0, n);
const GRAVE = new Set(['login', 'lista', 'sem_ciclo']);   // a loja inteira para
/* o que mostrar da loja: { usa, nivel: 'grave' | 'alerta' | 'nao_sei' | 'ok', avisos: [{ ids, tipo, texto, pedidos }], ultimo_completo, pendentes }.
   O id do aviso é por pedido (e motivo) ou, sem pedido, por dia: o OK tira o que foi visto, e o que continuar no dia seguinte volta */
function daLoja(e, loja, agora = Date.now()) {
  if (!loja || !e || e.tipo === 'sem_rota') return { usa: false };
  if (e.tipo !== 'ok') {
    if (e.tipo === 'sem_resposta' && agora - (e.desde || agora) < CALADO_MS) return { usa: true, nivel: 'ok', avisos: [], lendo: true };   // (a tela não avisa; o conector diz que ainda não leu)
    const porque = e.tipo === 'chave' ? 'o serviço da Shopee recusou a chave: no Render, serviço Mover-Pedidos-Aguardando-x-Atendido, aba Environment, a SHOPEE_SYNC_KEY não é a que ele espera' : 'o serviço da Shopee não responde (' + e.motivo + ')';
    return { usa: true, nivel: 'nao_sei', avisos: [{ ids: [], tipo: e.tipo, texto: 'Não consegui ver se o envio da Shopee está andando: ' + porque + '.', pedidos: [] }] };
  }
  const l = e.lojas.find((x) => x && String(x.loja) === String(loja));
  if (!l) return { usa: false };
  const dia = new Date(agora).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  const avisos = (Array.isArray(l.alertas) ? l.alertas : []).filter((a) => a && a.texto).map((a) => {
    const pedidos = (Array.isArray(a.pedidos) ? a.pedidos : []).map((p) => texto(p, 30)).filter((p) => /^[A-Za-z0-9]+$/.test(p)).slice(0, 50), tipo = /^[a-z_]{1,20}$/.test(a.tipo) ? a.tipo : 'outro', st = /^[a-z_]{1,40}$/.test(a.status || '') ? a.status : '';
    return { tipo, texto: texto(a.texto, 400), pedidos, ids: pedidos.length ? pedidos.map((p) => [tipo, st, p].join('|')) : [[tipo, st, dia].join('|')] };
  });
  return { usa: true, em: e.em, nivel: avisos.some((a) => GRAVE.has(a.tipo)) ? 'grave' : avisos.length ? 'alerta' : 'ok', avisos, ultimo_completo: l.ultimo_completo || null, pendentes: l.pendentes && l.pendentes.total != null ? l.pendentes.total : null };
}

/* onde perguntar, pela ficha da empresa (as mesmas variáveis da venda do dia): { url, chave, loja } */
function alvoDaEmpresa(empresa, ficha) {
  const c = ficha || require('./config-empresa').configCheckout(empresa), vd = c.vendasDia || {};
  return { url: String(c.ler(vd.shopeeUrl) || ''), chave: String(c.ler(vd.shopeeKey) || ''), loja: String(c.ler(vd.shopeeLoja) || c.loja || '') };
}
async function daEmpresa(empresa, { leitor = _doProcesso, ficha, agora = Date.now() } = {}) {
  const a = alvoDaEmpresa(empresa, ficha);
  if (!a.url || !a.chave) return { usa: false };
  return daLoja(await leitor.estado(a.url, a.chave), a.loja, agora);
}
/* o aviso pra quem já deu OK em alguns: some o que só tem id visto. → { nivel, avisos } */
function semVistos(v, vistos) {
  if (!v || !v.usa) return v;
  const avisos = v.avisos.map((a) => Object.assign({}, a, { ids: a.ids.filter((i) => !vistos.has(i)), sem_ok: !a.ids.length })).filter((a) => a.ids.length || a.sem_ok);
  return Object.assign({}, v, { avisos, nivel: v.nivel === 'nao_sei' ? 'nao_sei' : avisos.some((a) => GRAVE.has(a.tipo)) ? 'grave' : avisos.length ? 'alerta' : 'ok' });
}

module.exports = { criarLeitor, daLoja, daEmpresa, alvoDaEmpresa, semVistos };
