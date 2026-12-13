'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   📊 RELATÓRIOS DO WMS — as rotas (13/12/2026). O dono: "Tem parte de relatório? … pense td q da pra bolar e entregar de relatorio
   e dados e apresentar nessa tela de relatórios. Se é q talvez ja tenha, aí me diz só onde está. Senao, bora criar." (O plano, um
   PR por parte, está em docs/NORTE-WMS.md, passo 10.)

   SÓ ADMIN (a regra da aprovação: admin explícito na lista da empresa) — o relatório soma o galpão inteiro e o custo do que está
   parado; o dono: "custo só o admin consegue ver" e, em 11/12, "Deixa esse número de sku, quantos itens já contados, pra admin só
   ver". O estoquista não recebe o link (lib/checkout/painel/atalhos-galpao) e, se abrir o endereço, leva 403.

   Rotas (com a sessão do checkout, SÓ ADMIN):
     GET <prefixo>/galpao-relatorios           a tela (lib/checkout/painel/relatorios-galpao)
     GET <prefixo>/galpao-relatorios-saidas    ?dias=N (1 a 366; sem ele, desde o começo) → { ok, dias, desde, ate, completo,
           lido_desde, saidas: [{ sku, nome, endereco, vezes, unidades, ultima, empresa?, empresa_nome? }], por_dia: [{ dia, vezes,
           unidades }], listas, sem_lista, ignoradas, vizinha? } — o que SAIU pela separação do WMS no período, das duas empresas
           do galpão (10b — a conta é lib/galpao-saidas; o nome de quem separou NÃO vai)
   10a — o ESTOQUE do que for marcado: a tela lê as rotas que já existem — GET <prefixo>/enderecos-planta (a planta) e GET
   <prefixo>/localizacao-tudo (o estoque contado; o custo só vai pra sessão de admin) — e faz as contas nela
   (lib/checkout/painel/relatorio-estoque-galpao).
   10b — O QUE MAIS SAI: `o.lancamentosDesde({ tipos, desde })` lê o histórico desta empresa (lib/galpao-estoque) e a vizinha
   mostra o dela pela peça 'local' (lib/checkout/galpao-vizinha). A vizinha fora do ar NÃO esconde o que é daqui — e a resposta
   diz (`vizinha.erro`), pra tela avisar que falta. O histórico é lido pelo FIM (lib/galpao-historico): quando o período pedido
   começa antes do que foi lido, `completo` vem false e `lido_desde` diz a partir de quando o número é inteiro.
   ───────────────────────────────────────────────────────────────────────────── */
function criar(o) {
  for (const n of ['prefixo', 'json', 'validarSessao', 'marca', 'souAdmin']) if (!o || !o[n]) throw new Error('rotas-galpao-relatorios: falta ' + n);
  const { prefixo, json, validarSessao, marca, souAdmin } = o;
  const TELA = prefixo + '/galpao-relatorios', SAIDAS = TELA + '-saidas';
  const EU = String(o.empresaId || '');
  /* a vizinha no galpão (nunca estoura; a própria empresa não é vizinha dela) → { id, nome, local? } | null */
  const vizinha = () => { let v = null; try { v = typeof o.vizinha === 'function' ? o.vizinha() : null; } catch (e) { v = null; } return v && v.id && String(v.id) !== EU ? v : null; };
  /* o histórico de uma empresa, sem estourar → { ok, linhas, inteiro, antiga } | { ok:false, erro } */
  const ler = (f, pedido, quemE) => {
    if (typeof f !== 'function') return { ok: false, erro: quemE };
    let r = null;
    try { r = f(pedido); } catch (e) { return { ok: false, erro: String((e && e.message) || e).slice(0, 160) }; }
    return r && r.ok === true && Array.isArray(r.linhas) ? r : { ok: false, erro: String((r && r.erro) || 'sem resposta').slice(0, 160) };
  };
  /* 10b — o que saiu pela separação no período, das duas empresas do galpão */
  function saidas(res, urlObj) {
    const G = require('../galpao-saidas');
    const agora = typeof o.agora === 'function' ? Number(o.agora()) : Date.now();
    const dias = G.diasDe(urlObj.searchParams ? urlObj.searchParams.get('dias') : null), desde = G.desdeDe(dias, agora);
    const pedido = { tipos: ['separacao'], desde };
    const meu = ler(o.lancamentosDesde, pedido, 'os relatórios estão sem o histórico do galpão');
    if (!meu.ok) { json(res, 500, { ok: false, erro: meu.erro }); return true; }
    const partes = [G.somar(meu.linhas, null)];
    /* até onde o que foi lido é inteiro: a empresa que não leu o arquivo desde o começo só sabe de `antiga` pra cá */
    let lidoDesde = meu.inteiro === true ? null : (meu.antiga || null), cortou = meu.inteiro !== true;
    const v = vizinha();
    let info;
    if (v) {
      info = { id: String(v.id), nome: String(v.nome || v.id) };
      const dela = ler(v.local && v.local.lancamentosDesde, pedido, 'o WMS da ' + info.nome + ' não está no ar');
      if (dela.ok) {
        partes.push(G.somar(dela.linhas, info));
        if (dela.inteiro !== true) { cortou = true; if (dela.antiga && (!lidoDesde || dela.antiga > lidoDesde)) lidoDesde = dela.antiga; }
      } else info.erro = dela.erro;
    }
    /* completo: tudo lido desde o começo, ou o período pedido começa DEPOIS do ponto em que a leitura cortou */
    const completo = !cortou || Boolean(desde && lidoDesde && desde >= lidoDesde);
    const corpo = Object.assign({ ok: true, dias, desde, ate: new Date(agora).toISOString(), completo, lido_desde: cortou ? lidoDesde : null },
      G.juntar(partes, desde ? G.diaDe(desde) : null, G.diaDe(agora)), info ? { vizinha: info } : {});
    json(res, 200, corpo);
    return true;
  }
  return async function rotasGalpaoRelatorios(req, res, urlObj, method) {
    const p = urlObj && urlObj.pathname;
    if (p !== TELA && p !== SAIDAS) return false;
    const sess = validarSessao(req.headers && req.headers.cookie);
    if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
    const quem = String((sess && sess.nome) || sess || '');
    if (souAdmin(quem) !== true) { json(res, 403, { ok: false, erro: 'só admin' }); return true; }
    if (method !== 'GET') { json(res, 405, { ok: false, erro: 'método não aceito' }); return true; }
    if (p === SAIDAS) return saidas(res, urlObj);
    /* de quem é a tela, com o galpão dividido (o produto sem carimbo é dela) — como no 📍 Mapeamento */
    const v = vizinha();
    const casa = v && o.empresaId ? { id: String(o.empresaId), nome: String(o.empresaNome || o.empresaId) } : null;
    let tela;
    try { tela = require('./painel/relatorios-galpao').renderizar(marca, { casa }); }
    catch (e) { json(res, 500, { ok: false, erro: 'tela dos relatórios: ' + e.message }); return true; }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(tela);
    return true;
  };
}

module.exports = { criar };
