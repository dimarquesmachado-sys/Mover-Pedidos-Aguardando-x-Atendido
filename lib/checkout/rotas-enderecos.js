'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/checkout/rotas-enderecos.js — ENDEREÇOS DO GALPÃO E ETIQUETAS (30/11/2026)

   1º passo da contagem que começa em 01/12 (pedido do dono): o estoquista gera as etiquetas de endereço em lote (rua,
   prédios, níveis, apartamentos), vê a prévia, imprime na Zebra e cola nas vigas e prateleiras. O endereço impresso fica
   CADASTRADO (lib/galpao-enderecos): é o que a contagem por localização vai reconhecer quando ele bipar.

   O cadastro é um só pro galpão; a tela é servida no checkout de cada empresa (com a marca dela) — quem está logado no
   checkout da empresa pode gerar e imprimir (é o estoquista quem etiqueta o galpão).

   Rotas (todas exigem a sessão do checkout):
     GET  <prefixo>/enderecos                  → a tela
     POST <prefixo>/enderecos-gerar            { faixa | predios | codigos, registrar } → { ok, enderecos, novos?, ja? }
                                               registrar:false = só a prévia; true = cadastra (o que já existe fica)
                                               predios: ['A-02','A-03'] = todas as posições desses prédios, pela
                                               PLANTA do galpão (lib/galpao-planta — 01/12, o mapa da tela);
                                               codigos: ['A-02-03-02'] = endereços avulsos que existem na planta
     GET  <prefixo>/enderecos-planta           → { ok, ruas, totais, ajustes: { erro, ultima } } (o mapa que a tela desenha)
     POST <prefixo>/enderecos-planta-mudar     { acao: 'editar'|'novo'|'tirar'|'defeito', codigo?, rua?, lado?, niveis?, aptos?, defeito? }
                                               → o resultado de P.mudar (02/12 — o dono muda a planta pelo painel). SÓ O
                                               ADMIN (ctx.souAdmin, a mesma regra do ✅ Aprovar); o estoquista recebe 403.
                                               03/12 (Codex #1094): ligar/desligar a área de defeito só com o prédio VAZIO
                                               nas empresas do galpão (ctx.contadoNoPredio e a vizinha) — senão 409 com o
                                               que está contado lá
     GET  <prefixo>/enderecos-lista[?rua=A]    → { ok, enderecos }
     GET  <prefixo>/enderecos-ver?codigo=…     → { ok, endereco | null, codigo? }
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const G = require('../galpao-enderecos');
const P = require('../galpao-planta');

/* 03/12 (Codex #1094) — o que as empresas do galpão contaram num prédio: esta (ctx.contadoNoPredio) e a vizinha (a peça da
   localização dela, lib/checkout/galpao-vizinha). Sem a peça de alguma, "não deu pra conferir" — nunca "vazio" */
function contadoNoGalpaoDe(ctx, predio) {
  const pedir = (f, quem) => { try { const r = f(predio); return r && r.ok === true && Array.isArray(r.itens) ? r : { ok: false, erro: quem + ((r && r.erro) || 'sem resposta') }; } catch (e) { return { ok: false, erro: quem + String((e && e.message) || e) }; } };
  if (typeof ctx.contadoNoPredio !== 'function') return { ok: false, erro: 'a contagem do galpão não está ligada aqui' };
  const minhas = pedir(ctx.contadoNoPredio, '');
  if (!minhas.ok) return minhas;
  let v = null;
  try { v = typeof ctx.vizinha === 'function' ? ctx.vizinha() : null; } catch (e) { v = null; }
  if (!v) return minhas;
  if (!v.local || typeof v.local.contadoNoPredio !== 'function') return { ok: false, erro: 'o WMS da ' + v.nome + ' não está no ar' };
  const dela = pedir(v.local.contadoNoPredio, v.nome + ': ');
  if (!dela.ok) return dela;
  return { ok: true, itens: minhas.itens.concat(dela.itens.map((x) => Object.assign({}, x, { empresa: v.nome }))) };
}

function criar(ctx) {
  for (const n of ['prefixo', 'json', 'readBody', 'validarSessao', 'marca']) {
    if (!ctx || ctx[n] === undefined) throw new Error('rotas-enderecos: falta ' + n + ' no contexto');
  }
  const { prefixo, json, readBody, validarSessao, marca } = ctx;
  const agora = ctx.agora || (() => Date.now());
  const contadoNoGalpao = (predio) => contadoNoGalpaoDe(ctx, predio);

  function sessao(req) { return validarSessao(req.headers && req.headers['cookie']); }

  return async function rotasEnderecos(req, res, urlObj, method) {
    const p = urlObj && urlObj.pathname;
    if (typeof p !== 'string' || (p !== prefixo + '/enderecos' && p.indexOf(prefixo + '/enderecos-') !== 0)) return false;

    const sess = sessao(req);
    if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }

    if (method === 'GET' && p === prefixo + '/enderecos') {
      let tela;
      /* os atalhos levam o ✅ Aprovar só pra admin (ctx.souAdmin — a regra da aprovação); sem a peça, ninguém */
      try { tela = require('./painel/enderecos').renderizar(marca, { admin: typeof ctx.souAdmin === 'function' && ctx.souAdmin(String(sess.nome || sess || '')) === true }); }
      catch (e) { json(res, 500, { ok: false, erro: 'tela de endereços: ' + e.message }); return true; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(tela);
      return true;
    }

    if (method === 'POST' && p === prefixo + '/enderecos-gerar') {
      let body;
      try { body = await readBody(req); } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      /* de onde vêm os endereços: os prédios tocados no mapa, endereços avulsos da planta ou a faixa digitada */
      const f = Array.isArray(body && body.predios) ? P.enderecosDosPredios(body.predios)
        : Array.isArray(body && body.codigos) ? P.enderecosDosCodigos(body.codigos)
          : G.gerarFaixa(body && body.faixa);
      if (!f.ok) { json(res, 400, f); return true; }
      /* faixa que contradiz o que já está colado (prédio de outro tipo, nível com/sem apartamento) é recusada JÁ NA PRÉVIA,
         e o registrar confere de novo antes de imprimir (409 = conflito com o cadastro; 500 = disco) */
      if (!(body && body.registrar === true)) {
        const c = G.conferir(f.enderecos);
        if (!c.ok) { json(res, c.conflitos ? 409 : 500, c); return true; }
        json(res, 200, { ok: true, enderecos: f.enderecos });
        return true;
      }
      const r = G.registrar(f.enderecos, String(sess.nome || sess || ''), agora());
      if (!r.ok) { json(res, r.conflitos ? 409 : 500, r); return true; }
      json(res, 200, { ok: true, enderecos: f.enderecos, novos: r.novos, ja: r.ja });
      return true;
    }

    if (method === 'GET' && p === prefixo + '/enderecos-planta') {
      json(res, 200, { ok: true, ruas: P.ruas(), totais: P.totais(), ajustes: P.ajustesInfo() });
      return true;
    }

    /* 02/12 — o admin muda a planta pelo painel (o dono: "menos trabalho pra vc, mais autonomia aqui pra mim"). Quem decide
       se é admin é o SERVIDOR, pela mesma regra do ✅ Aprovar; sem a regra no contexto, ninguém muda */
    if (method === 'POST' && p === prefixo + '/enderecos-planta-mudar') {
      const nome = String(sess.nome || sess || '');
      if (!(typeof ctx.souAdmin === 'function' && ctx.souAdmin(nome) === true)) { json(res, 403, { ok: false, erro: 'só o admin muda a planta do galpão' }); return true; }
      let body;
      try { body = await readBody(req); } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      /* 03/12 (Codex #1094) — ligar ou desligar a ÁREA DE DEFEITO muda a CONTA do que já está contado no prédio (sai do
         GERAL, ou entra nele) sem ninguém aprovar: o Bling ficaria com o número de antes e a aprovação, sem o que lançar.
         Só muda com o prédio VAZIO nas empresas do galpão — mova (➡️) ou apague (🗑️) o que está lá antes. Sem dar pra
         conferir, não muda (nada foi mudado é melhor que a conta errada calada) */
      if (body && body.acao === 'defeito' && typeof body.defeito === 'boolean') {
        const pr = P.predio(body.codigo);
        if (pr && !!pr.defeito !== body.defeito) {
          const c = contadoNoGalpao(pr.codigo);
          if (!c.ok) { json(res, 409, { ok: false, erro: 'não consegui conferir o que está contado no ' + pr.codigo + ' (' + c.erro + ') — nada foi mudado' }); return true; }
          if (c.itens.length) {
            const lista = c.itens.slice(0, 3).map((x) => x.endereco + ' ' + x.sku + ' ×' + x.qtd + (x.empresa ? ' (' + x.empresa + ')' : '')).join(', ') + (c.itens.length > 3 ? ' e mais ' + (c.itens.length - 3) : '');
            json(res, 409, { ok: false, contado: c.itens.slice(0, 50), erro: 'o ' + pr.codigo + ' tem produto contado (' + lista + ') — mova (➡️) ou apague (🗑️) o que está lá antes de mudar a área de defeito' });
            return true;
          }
        }
      }
      const r = P.mudar(body, nome, agora());
      json(res, r.ok ? 200 : (r.status || 400), r);
      return true;
    }

    if (method === 'GET' && p === prefixo + '/enderecos-lista') {
      const r = G.listar(urlObj.searchParams.get('rua') || '');
      json(res, r.ok ? 200 : 500, r);
      return true;
    }

    if (method === 'GET' && p === prefixo + '/enderecos-ver') {
      const r = G.buscar(urlObj.searchParams.get('codigo') || '');
      json(res, r.ok ? 200 : (r.erro && /inválido/.test(r.erro) ? 400 : 500), r);
      return true;
    }

    json(res, 404, { ok: false, erro: 'rota de endereços desconhecida' });
    return true;
  };
}

module.exports = { criar, contadoNoGalpaoDe };
