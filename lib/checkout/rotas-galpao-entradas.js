'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/checkout/rotas-galpao-entradas.js — AS ROTAS DO 🚚 A GUARDAR (07/12/2026 — passo 4 do WMS, docs/NORTE-WMS.md: "tudo que
   entra, entra numa posição"). As notas de ENTRADA do Bling desta empresa (lib/galpao-entradas) com os produtos de cada uma e
   ONDE cada produto já está no WMS (a contagem desta empresa — quem procura espaço pra guardar vê onde já tem o mesmo
   produto). Só mostra: nada aqui muda posição nem o Bling (o guardar é o passo seguinte).

   Rotas (todas com a sessão do checkout):
     GET  <prefixo>/guardar         a tela (lib/checkout/painel/guardar), com a marca da empresa
     GET  <prefixo>/guardar-notas   { ok, notas:[{ id, numero, serie, data_emissao, tipo, cfops, itens:[{ codigo, descricao,
                                    quantidade, unidade, gtin, cfop, img, onde:[{ endereco, qtd }] | null }] }], atualizado_em,
                                    nao_lidas:[{ id, numero, data_emissao, motivo }], atualizando, leitura, planta_erro? } — as
                                    notas guardadas no arquivo, a mais nova primeiro (`nao_lidas`: as que o Bling não deixou ler).
                                    Passados ATUALIZAR_MS da última rodada (PROXIMA_MS quando ficou nota pra próxima ou a última
                                    não veio inteira — "não sei" tenta logo de novo), o pedido DISPARA a leitura do Bling por trás
                                    (não espera: `atualizando: true` e a tela pergunta de novo) — uma rodada por vez, até LEITURAS
                                    detalhes de nota por rodada. `atualizado_em`: a última lista que veio INTEIRA (null: nenhuma
                                    ainda); `leitura` (Codex #1179): como foi a última rodada — { em, inteira, problema?,
                                    ficaram_pra_proxima, mais } (`mais`: vem outra rodada; a tela pergunta de novo). `onde`: as posições do produto
                                    na contagem desta empresa, fora a área de defeito; a planta que não lê não diz o que é
                                    defeito: `onde` null e `planta_erro` (nunca "não está no WMS" no escuro).
   Erro: { ok:false, erro } — 401 (sem sessão), 500 (o arquivo das notas ou a contagem que não lê).
   ═══════════════════════════════════════════════════════════════════════════════ */
const path = require('path');
const { criar: criarEntradas } = require('../galpao-entradas');
const { criar: criarEstoque, chaveSku } = require('../galpao-estoque');

const ATUALIZAR_MS = 10 * 60 * 1000;   /* a lista do Bling, no máximo a cada 10 min (a nota de entrada chega uma ou duas por dia) */
const PROXIMA_MS = 60 * 1000;          /* ficou nota pra próxima rodada (a 1ª vez, com o mês inteiro): a próxima já em 1 min */
const LEITURAS = 40;                   /* detalhes de nota por rodada */
const PRAZO_MS = 20000;                /* cada ida ao Bling */

function criar(ctx) {
  for (const n of ['prefixo', 'json', 'validarSessao', 'CACHE_DIR', 'blingGet']) {
    if (!ctx || ctx[n] === undefined) throw new Error('rotas-galpao-entradas: falta ' + n + ' no contexto');
  }
  const { prefixo, json, validarSessao, CACHE_DIR } = ctx;
  const agora = ctx.agora || (() => Date.now());
  const ehDefeito = typeof ctx.ehDefeito === 'function' ? ctx.ehDefeito : require('../galpao-planta').ehDefeito;
  /* (a regra da separação — rotas-galpao-separacao: a planta mudada que não lê volta à do código, sem as áreas de defeito
     marcadas, e o ehDefeito dela responde "não é defeito", calado) */
  const erroDaPlanta = () => {
    try { return (typeof ctx.erroDaPlanta === 'function' ? ctx.erroDaPlanta() : require('../galpao-planta').ajustesInfo().erro) || null; }
    catch (e) { return String((e && e.message) || e); }
  };
  /* abertos na 1ª requisição (montar a rota não mexe em disco) */
  let _entradas = null, _estoque = null;
  const entradas = () => _entradas || (_entradas = criarEntradas({ arquivo: path.join(CACHE_DIR, 'galpao-entradas.json'), agora }));
  const estoque = () => _estoque || (_estoque = criarEstoque({ arquivo: path.join(CACHE_DIR, 'galpao-estoque.json') }));
  const _fotos = typeof ctx.lerIndiceEan === 'function' ? require('./galpao-foto-indice').criar({ lerIndice: ctx.lerIndiceEan, agora }) : null;
  const fotoDe = (sku) => { try { return (_fotos && _fotos.fotoDe(sku)) || null; } catch (e) { return null; } };

  /* uma ida ao Bling com prazo: passou dele, `prazo: true` (a rodada para ali — lib/galpao-entradas) e o pedido é CANCELADO de
     verdade (Codex #1179: só largar a espera deixava a conexão pendurada — a rodada seguinte abria outra por cima; o blingGet
     de lib/checkout/base-funcoes leva o `signal` até o fetch) */
  const ler = (caminho) => new Promise((res) => {
    const ac = new AbortController();
    const tm = setTimeout(() => { ac.abort(); res({ ok: false, status: 0, data: null, prazo: true }); }, Number(ctx.prazoMs) || PRAZO_MS);
    Promise.resolve().then(() => ctx.blingGet(caminho, undefined, ac.signal)).then((r) => { clearTimeout(tm); res(r); }, () => { clearTimeout(tm); res({ ok: false, status: 0, data: null }); });
  });
  /* A RODADA: uma por vez; a última diz quando pode a próxima — logo (PROXIMA_MS) quando ficou nota pra próxima ou ela não veio
     inteira (o 429, o prazo, o arquivo que não gravou: "não sei" tenta de novo logo, não daqui a 10 min) */
  let rodando = null, ultimaEm = null, ultimo = null;
  /* o problema da rodada (o resumo dela, desta vez do servidor; ou o `ultima` do arquivo, depois de reiniciar) | null */
  /* (Codex #1179) o detalhe que não veio (e fica pendente: lib/galpao-entradas) também é problema — e pergunta de novo logo */
  const problemaDe = (u) => (!u ? null : u.ok === false ? (u.erro || 'a leitura do Bling não deu certo') : u.lista_incompleta || (u.parou_no_prazo ? 'o Bling passou do prazo' : null) ||
    u.detalhe_incompleto || (u.inteira === false ? 'a lista do Bling não veio inteira' : null));
  const deNovoLogo = (u) => !!(u && (problemaDe(u) || u.ficaram_pra_proxima > 0));
  function talvezAtualizar() {
    if (rodando) return rodando;
    const t = agora(), espera = deNovoLogo(ultimo) ? PROXIMA_MS : ATUALIZAR_MS;
    if (ultimaEm != null && t - ultimaEm < espera && t >= ultimaEm) return null;
    ultimaEm = t;
    rodando = Promise.resolve().then(() => entradas().atualizar({ ler, leituras: LEITURAS }))
      .catch((e) => ({ ok: false, erro: String((e && e.message) || e).slice(0, 200) }))
      .then((r) => { ultimo = Object.assign({ em: new Date(t).toISOString() }, r); rodando = null; return r; });
    return rodando;
  }

  const rotasGalpaoEntradas = async function rotasGalpaoEntradas(req, res, urlObj, method) {
    const p = urlObj && urlObj.pathname;
    if (typeof p !== 'string' || (p !== prefixo + '/guardar' && p.indexOf(prefixo + '/guardar-') !== 0)) return false;
    const sess = validarSessao(req.headers && req.headers['cookie']);
    if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
    const quem = String(sess.nome || sess || '');
    if (method === 'GET' && p === prefixo + '/guardar') {
      let tela;
      try { tela = require('./painel/guardar').renderizar(ctx.marca, { admin: typeof ctx.souAdmin === 'function' && ctx.souAdmin(quem) === true }); }
      catch (e) { json(res, 500, { ok: false, erro: 'tela do a guardar: ' + e.message }); return true; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(tela);
      return true;
    }
    if (method === 'GET' && p === prefixo + '/guardar-notas') {
      talvezAtualizar();
      const l = entradas().lista();
      if (!l.ok) { json(res, 500, { ok: false, erro: l.erro }); return true; }
      /* onde cada produto já está: a contagem lida UMA vez pra todos (fora a área de defeito) */
      const skus = [...new Set([].concat(...l.notas.map((n) => n.itens.map((it) => it.codigo))).filter(Boolean))];
      const oe = skus.length ? estoque().ondeEstao(skus) : { ok: true, locais: {} };
      if (!oe.ok) { json(res, 500, { ok: false, erro: oe.erro || 'não consegui ler a contagem do galpão' }); return true; }
      const ep = erroDaPlanta();
      const ondeDe = (sku) => {
        if (ep || !sku) return null;
        const r = [];
        for (const x of oe.locais[chaveSku(sku)] || []) {
          let def; try { def = ehDefeito(x.endereco); } catch (e) { def = null; }
          if (def !== true && def !== false) return null;
          if (!def) r.push({ endereco: x.endereco, qtd: x.qtd });
        }
        return r;
      };
      const notas = l.notas.map((n) => ({ id: n.id, numero: n.numero, serie: n.serie, data_emissao: n.data_emissao, tipo: n.tipo, cfops: n.cfops,
        itens: n.itens.map((it) => Object.assign({}, it, { img: it.codigo ? fotoDe(it.codigo) : null, onde: ondeDe(it.codigo) })) }));
      /* (Codex #1179) como foi a última rodada: a desta vez do servidor (inclui a que nem gravou) ou a do arquivo (depois de reiniciar) */
      const u = ultimo || l.ultima, problema = problemaDe(u);
      const leitura = u ? Object.assign({ em: u.em || null, inteira: !problema, ficaram_pra_proxima: Number(u.ficaram_pra_proxima) || 0, mais: deNovoLogo(u) },
        u.a_ler_de_novo > 0 ? { a_ler_de_novo: Number(u.a_ler_de_novo) } : {}, problema ? { problema: String(problema).slice(0, 200) } : {}) : null;
      json(res, 200, Object.assign({ ok: true, notas, nao_lidas: l.nao_lidas, atualizado_em: l.atualizado_em, atualizando: !!rodando, leitura }, ep ? { planta_erro: String(ep).slice(0, 160) } : {}));
      return true;
    }
    json(res, 404, { ok: false, erro: 'não achei ' + p });
    return true;
  };
  /* (os testes esperam a rodada que o pedido disparou) */
  rotasGalpaoEntradas.rodada = () => rodando;
  return rotasGalpaoEntradas;
}

module.exports = { criar, ATUALIZAR_MS, PROXIMA_MS, LEITURAS };
