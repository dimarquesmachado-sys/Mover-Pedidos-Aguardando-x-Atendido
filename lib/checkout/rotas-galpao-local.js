'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/checkout/rotas-galpao-local.js — LOCALIZAÇÃO: o que tem em cada endereço (30/11/2026, contagem de 01/12)

   O dono: o estoquista bipa ou digita a localização e vê tudo que tem lá (foto, título, SKU, EAN e quantidade), edita,
   adiciona, e move de um lugar pro outro (De → Para). "Se tiver algum pedido, em atendido ou aguardando, tem que ser
   sinalizado a quantidade do produto pro estoquista saber."

   O endereço tem que estar CADASTRADO (impresso pela tela de Endereços — lib/galpao-enderecos). O que é contado fica na
   contagem do galpão DA EMPRESA (lib/galpao-estoque, na pasta de cache dela). Kit não se conta (o estoque é dos
   componentes): na 1ª vez que um SKU entra no galpão, o Bling diz se é kit — se não der pra perguntar agora, entra e
   fica marcado (a aprovação do admin confere de novo antes de mexer no Bling).

   "Em pedidos": a fila do checkout desta empresa — todo pedido no manifesto que ainda não foi conferido, menos o Full
   (sai do galpão do marketplace); os com prazo do ML ("aguardando o ML liberar") contam como AGUARDANDO, o resto como
   ATENDIDO. Kit explode nos componentes, como na separação.

   Rotas (todas com a sessão do checkout):
     GET  <prefixo>/localizacao                   a tela
     GET  <prefixo>/localizacao-ver?codigo=       { ok, endereco|null, codigo, itens:[… fila] }
     GET  <prefixo>/localizacao-produto?sku=      { ok, sku, locais, total, fila }
     POST <prefixo>/localizacao-definir           { codigo, sku, qtd, produto } → { ok, item, de, locais, kit_nao_conferido? }
     POST <prefixo>/localizacao-mover             { de, para, sku, qtd? }      → { ok, de, para, locais }
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const path = require('path');
const G = require('../galpao-enderecos');
const { criar: criarEstoque, chaveSku } = require('../galpao-estoque');

const FILA_CACHE_MS = 30000;

function criar(ctx) {
  for (const n of ['prefixo', 'json', 'readBody', 'validarSessao', 'marca', 'readJson', 'CACHE_DIR', 'MANIFEST_FILE', 'CONFERIDOS_FILE']) {
    if (!ctx || ctx[n] === undefined) throw new Error('rotas-galpao-local: falta ' + n + ' no contexto');
  }
  const { prefixo, json, readBody, validarSessao, marca, readJson, CACHE_DIR, MANIFEST_FILE, CONFERIDOS_FILE } = ctx;
  const agora = ctx.agora || (() => Date.now());
  /* a contagem do galpão DESTA empresa, na pasta de cache dela — aberta na 1ª requisição (montar a rota não mexe em disco) */
  let _estoque = null;
  const estoque = () => _estoque || (_estoque = criarEstoque({ arquivo: path.join(CACHE_DIR, 'galpao-estoque.json') }));

  /* ── A FILA DE PEDIDOS por SKU → { SKU: { atendido, aguardando, pedidos } } ──
     ATENDIDO: o manifesto do checkout (é só o que está na situação ATENDIDO do Bling, na janela de 60 dias), menos os já
     conferidos e o Full; kit explode nos componentes como na separação (o snapshot já traz a qtd × a do kit).
     AGUARDANDO: a situação pra onde o F1 manda o pedido sem etiqueta — NÃO está no manifesto, então vem do Bling: a lista
     no máximo a cada 5 min, só quando a tela pede; os itens de cada pedido são lidos UMA vez (pedido não muda de itens),
     no máximo 25 por vez. Kit: pelo cache de kits do checkout da empresa; produto fora dele, pelo detalhe do Bling.
     O que não deu pra ler sai marcado (aguardando_incompleto) — a tela diz "pode ter mais", nunca um número mentindo. */
  function filaAtendido() {
    const man = readJson(MANIFEST_FILE, {}) || {}, conf = readJson(CONFERIDOS_FILE, {}) || {};
    const pedidos = {}, ids = new Set(Object.keys(man));
    for (const id of ids) {
      const e = man[id];
      if (!e || conf[id] || e.full_ml) continue;
      const snap = readJson(path.join(CACHE_DIR, String(id), 'pedido.json'), null);
      if (!snap || !Array.isArray(snap.itens)) continue;
      const itens = [];
      for (const it of snap.itens) {
        if (it && it.tipo === 'kit' && Array.isArray(it.componentes) && it.componentes.length) for (const c of it.componentes) itens.push({ sku: c.sku, qtd: c.qtd });
        else if (it) itens.push({ sku: it.sku, qtd: it.qtd });
      }
      pedidos[id] = itens;
    }
    return { pedidos, ids };
  }

  const AG_LISTA_MS = 5 * 60000, AG_REFAZ_MS = 60000, AG_DETALHES_POR_VEZ = 25, AG_JANELA_DIAS = 60, AG_ESPERA_MS = 4000;
  const _agItens = new Map();          /* id do pedido → [{sku, qtd}] (já com o kit explodido) */
  let _agLista = null, _agEmVoo = null;
  const dia = (t) => new Date(t).toISOString().slice(0, 10);
  const pausa = () => (typeof ctx.sleep === 'function' ? ctx.sleep(Number(ctx.PAUSA_MS) || 350) : Promise.resolve());
  function lerKits() { const k = readJson(path.join(CACHE_DIR, 'kit-estrutura.json'), null); return (k && k.kits && typeof k.kits === 'object') ? k.kits : {}; }

  async function itensDoPedidoAguardando(id, kits) {
    const r = await ctx.blingGet('/pedidos/vendas/' + encodeURIComponent(id));
    const ped = r && r.ok && r.data && r.data.data;
    if (!ped || !Array.isArray(ped.itens)) return null;
    const saida = [];
    for (const it of ped.itens) {
      const q = Number(it && it.quantidade || 0), prodId = it && it.produto && it.produto.id;
      let comps = prodId && Array.isArray(kits[prodId]) && kits[prodId].every((c) => c && c.sku) ? kits[prodId] : null;
      if (!comps && prodId && typeof ctx.produtoDetalhe === 'function') {
        await pausa();
        const prod = await ctx.produtoDetalhe(prodId);
        if (!prod) return null;                                     /* não sei se é kit: o pedido fica pra próxima */
        const est = prod.estrutura && Array.isArray(prod.estrutura.componentes) ? prod.estrutura.componentes : [];
        if (est.length) {
          comps = [];
          for (const c of est.slice(0, 12)) {
            await pausa();
            const pc = await ctx.produtoDetalhe(c && c.produto && c.produto.id);
            if (!pc || !pc.codigo) return null;
            comps.push({ sku: pc.codigo, qtd: Number(c.quantidade || 1) });
          }
        }
      }
      if (comps && comps.length) for (const c of comps) saida.push({ sku: c.sku, qtd: Number(c.qtd || 1) * q });
      else saida.push({ sku: it.codigo || '', qtd: q });
    }
    return saida;
  }

  async function atualizarAguardando() {
    const sit = Number(ctx.sitAguardando);
    const ids = [];
    let completa = true;
    for (let pag = 1; pag <= 3; pag++) {
      const r = await ctx.blingGet('/pedidos/vendas?idSituacao=' + sit + '&dataInicial=' + dia(agora() - AG_JANELA_DIAS * 86400000) +
        '&dataFinal=' + dia(agora() + 86400000) + '&limite=100&pagina=' + pag);
      const l = r && r.ok && r.data && Array.isArray(r.data.data) ? r.data.data : null;
      if (!l) { completa = false; break; }
      /* o filtro de situação é conferido aqui também: se o Bling ignorar o parâmetro, não entra pedido de outra situação */
      for (const p of l) if (p && p.id && p.situacao && Number(p.situacao.id) === sit) ids.push(String(p.id));
      if (l.length < 100) break;
      if (pag === 3) completa = false;
      await pausa();
    }
    /* lista que falhou (ou passou de 3 páginas) não prova que um pedido SAIU do aguardando: o que já se sabia continua */
    const todos = completa ? ids : [...new Set(ids.concat(_agLista ? _agLista.ids : []))];
    const kits = lerKits();
    let lidos = 0;
    for (const id of todos) {
      if (_agItens.has(id)) continue;
      if (lidos >= AG_DETALHES_POR_VEZ) break;
      lidos++;
      let itens = null;
      try { itens = await itensDoPedidoAguardando(id, kits); } catch (e) { itens = null; }
      if (itens) _agItens.set(id, itens);
      await pausa();
    }
    if (completa) for (const id of [..._agItens.keys()]) if (ids.indexOf(id) < 0) _agItens.delete(id);   /* saiu do AGUARDANDO */
    /* completa = a lista veio inteira E cada pedido dela tem os itens lidos (o que passou do teto ou falhou fica de fora);
       incompleta tenta de novo em 1 min, não em 5 */
    const inteira = completa && todos.every((id) => _agItens.has(id));
    _agLista = { t: inteira ? agora() : agora() - AG_LISTA_MS + AG_REFAZ_MS, ids: todos, completa: inteira };
  }

  /* quem DISPARA a leitura espera no máximo AG_ESPERA_MS; quem chega com ela em andamento não espera: o bipe não pode
     ficar preso no Bling — o que faltar segue carregando por trás e aparece no próximo bipe */
  async function filaAguardando() {
    if (!ctx.sitAguardando || typeof ctx.blingGet !== 'function') return { ids: [], completa: false };
    if ((!_agLista || agora() - _agLista.t >= AG_LISTA_MS) && !_agEmVoo) {
      _agEmVoo = atualizarAguardando().catch(() => { _agLista = { t: agora() - AG_LISTA_MS + AG_REFAZ_MS, ids: _agLista ? _agLista.ids : [], completa: false }; })
        .then(() => { _agEmVoo = null; });
      let relogio;
      await Promise.race([_agEmVoo, new Promise((ok) => { relogio = setTimeout(ok, AG_ESPERA_MS); })]);
      clearTimeout(relogio);
    }
    return _agLista ? { ids: _agLista.ids, completa: _agLista.completa && !_agEmVoo } : { ids: [], completa: false };
  }

  let _fila = null;
  async function fila() {
    /* incompleta não fica em cache: o próximo bipe já pega o que chegou do Bling (refazer é ler disco, sem Bling) */
    if (_fila && agora() - _fila.t < FILA_CACHE_MS && !_fila.parcial) return _fila.m;
    const at = filaAtendido(), ag = await filaAguardando();
    const m = {};
    const somar = (itens, tipo) => {
      const viu = new Set();
      for (const it of itens) {
        const k = chaveSku(it.sku); if (!k || k === '(SEM SKU)') continue;
        const x = m[k] || (m[k] = { atendido: 0, aguardando: 0, pedidos: 0 });
        x[tipo] += Number(it.qtd || 0);
        if (!viu.has(k)) { viu.add(k); x.pedidos++; }
      }
    };
    for (const id of Object.keys(at.pedidos)) somar(at.pedidos[id], 'atendido');
    /* um pedido que o F1 acabou de mover ainda pode estar no manifesto até a reconciliação: conta uma vez só */
    for (const id of ag.ids) if (!at.ids.has(id) && _agItens.has(id)) somar(_agItens.get(id), 'aguardando');
    _fila = { t: agora(), m, parcial: !ag.completa };
    return m;
  }
  async function filaDe(sku) {
    const f = (await fila())[chaveSku(sku)] || { atendido: 0, aguardando: 0, pedidos: 0 };
    return Object.assign({}, f, _fila.parcial ? { aguardando_incompleto: true } : {});
  }

  function enderecoCadastrado(cod) {
    const b = G.buscar(cod);
    if (!b.ok) return { erro: b.erro };
    if (!b.endereco) return { erro: (b.codigo || cod) + ' não está cadastrado — imprima a etiqueta em 🏷️ Endereços primeiro' };
    return { endereco: b.endereco };
  }

  return async function rotasGalpaoLocal(req, res, urlObj, method) {
    const p = urlObj && urlObj.pathname;
    if (typeof p !== 'string' || (p !== prefixo + '/localizacao' && p.indexOf(prefixo + '/localizacao-') !== 0)) return false;
    const sess = validarSessao(req.headers && req.headers['cookie']);
    if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
    const quem = String(sess.nome || sess || '');

    if (method === 'GET' && p === prefixo + '/localizacao') {
      let tela;
      try { tela = require('./painel/localizacao').renderizar(marca); }
      catch (e) { json(res, 500, { ok: false, erro: 'tela de localização: ' + e.message }); return true; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(tela);
      return true;
    }

    if (method === 'GET' && p === prefixo + '/localizacao-ver') {
      const b = G.buscar(urlObj.searchParams.get('codigo') || '');
      if (!b.ok) { json(res, /inválido/.test(b.erro) ? 400 : 500, b); return true; }
      if (!b.endereco) { json(res, 200, { ok: true, endereco: null, codigo: b.codigo, itens: [] }); return true; }
      const r = estoque().doEndereco(b.endereco.codigo);
      if (!r.ok) { json(res, 500, r); return true; }
      const itens = [];
      for (const it of r.itens) itens.push(Object.assign(it, { fila: await filaDe(it.sku) }));
      json(res, 200, { ok: true, endereco: b.endereco, codigo: b.endereco.codigo, itens });
      return true;
    }

    if (method === 'GET' && p === prefixo + '/localizacao-produto') {
      const r = estoque().ondeEsta(urlObj.searchParams.get('sku') || '');
      if (!r.ok) { json(res, /falta/.test(r.erro) ? 400 : 500, r); return true; }
      json(res, 200, Object.assign(r, { fila: await filaDe(r.sku) }));
      return true;
    }

    if (method === 'POST' && (p === prefixo + '/localizacao-definir' || p === prefixo + '/localizacao-mover')) {
      let body;
      try { body = await readBody(req); } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      body = body || {};

      if (p === prefixo + '/localizacao-definir') {
        const e = enderecoCadastrado(body.codigo);
        if (e.erro) { json(res, 400, { ok: false, erro: e.erro }); return true; }
        const sku = String(body.sku == null ? '' : body.sku).trim();
        let kitNaoConferido = false;
        /* kit não se conta: na 1ª vez que o SKU entra no galpão, pergunta ao Bling (uma vez por produto, não por bipe) */
        if (sku && Number(body.qtd) > 0 && typeof ctx.ehKitNoBling === 'function') {
          const ja = estoque().ondeEsta(sku);
          if (ja.ok && ja.total === 0) {
            let k = null;
            try { k = await ctx.ehKitNoBling(sku); } catch (er) { k = null; }
            if (k && k.kit) {
              const comps = (k.componentes || []).map((c) => c.sku || c.codigo || c.nome).filter(Boolean);
              json(res, 400, { ok: false, kit: true, componentes: k.componentes || [], erro: sku + ' é ' + (k.motivo === 'pai-de-variacao' ? 'pai de variação (grade)' : 'kit') +
                ' — o estoque é dos ' + (k.motivo === 'pai-de-variacao' ? 'produtos da grade' : 'componentes') + (comps.length ? ': conte ' + comps.join(', ') : '') });
              return true;
            }
            kitNaoConferido = !(k && k.sabido);
          }
        }
        const r = estoque().definir({ endereco: e.endereco.codigo, sku, qtd: body.qtd, produto: body.produto, quem, agora: agora() });
        if (!r.ok) { json(res, /falta|inválida/.test(r.erro) ? 400 : 500, r); return true; }
        json(res, 200, Object.assign(r, kitNaoConferido ? { kit_nao_conferido: true } : {}));
        return true;
      }

      const de = enderecoCadastrado(body.de);
      if (de.erro) { json(res, 400, { ok: false, erro: de.erro }); return true; }
      const para = enderecoCadastrado(body.para);
      if (para.erro) { json(res, 400, { ok: false, erro: para.erro }); return true; }
      const r = estoque().mover({ de: de.endereco.codigo, para: para.endereco.codigo, sku: body.sku, qtd: body.qtd, quem, agora: agora() });
      json(res, r.ok ? 200 : (/não consegui/.test(r.erro) ? 500 : 400), r);
      return true;
    }

    json(res, 404, { ok: false, erro: 'rota de localização desconhecida' });
    return true;
  };
}

module.exports = { criar };
