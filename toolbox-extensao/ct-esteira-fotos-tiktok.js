/* ESTEIRA — O TIKTOK SÓ ACEITA 9 FOTOS (Toolbox 2.1.60, 28/12/2026). O dono: "o tiktok só deixa 9 fotos. então tem isso de bolar um esquema pra exportar só 9 pro
   tiktok … seja excluindo e logo depois já reinserindo as imagens". A exportação do Bling manda todas as fotos. Aqui: antes do TikTok, o servidor deixa o produto com as
   9 primeiras; a exportação roda; e as fotos voltam, tenha dado certo ou não (se o Bling pode ainda estar exportando, `e.saiu`, quem devolve é o servidor, depois). Quem guarda a lista é o servidor (lib/checkout/rotas-fotos-tiktok): se a aba fechar no meio,
   ele devolve sozinho. Produto com até 9 fotos não é tocado.
   Se as fotos não voltarem (tenta 3 vezes), `presas` avisa quem chama: as próximas lojas sairiam com 9 fotos, então a Esteira para nelas (Codex #2402).
     esteiraComNoveFotos({ loja, produtos: [{ id, rotulo }], pedir(acao, id, dono) → resposta, log, parou(), exportar(), presas(rotulos), espera(ms) }) → o que exportar() devolver */
(function (raiz) {
  'use strict';
  function esteiraEhTikTok(loja) { return /tik\s*tok/i.test(String(loja || '')); }
  function nomes(l) { return l.slice(0, 8).map(function (p) { return p.rotulo; }).join(', ') + (l.length > 8 ? ' +' + (l.length - 8) : ''); }
  /* antes de cada exportação, pra qualquer loja: os SKUs que ainda estão com 9 fotos (a anterior foi parada, ou as fotos não voltaram). O servidor sabe, mesmo com a página
     aberta de novo (Codex #2402). Sem resposta dele, vale o que esta aba viu. pedir(ids) → { ok, presas } */
  var _presas = {};
  async function esteiraFotosPresas(o) {
    var r = null, ids = o.produtos.map(function (p) { return String(p.id); }); if (!ids.length) return '';
    try { r = await o.pedir(ids); } catch (e) { r = null; }
    if (r && r.ok) ids.forEach(function (id) { delete _presas[id]; if (r.presas.indexOf(id) >= 0) _presas[id] = 1; });
    return nomes(o.produtos.filter(function (p) { return _presas[String(p.id)]; }));
  }
  async function esteiraComNoveFotos(o) {
    if (!esteiraEhTikTok(o.loja) || !o.produtos.length) return o.exportar();
    var mexidos = [], cortados = [], i, r, saiu = false, dono = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    async function pede(acao, p) { try { return (await o.pedir(acao, p.id, dono)) || { ok: false, erro: 'o servidor n\u00e3o respondeu' }; } catch (e) { return { ok: false, erro: String((e && e.message) || e) }; } }
    try {
      o.log('   TikTok aceita at\u00e9 9 fotos: conferindo ' + o.produtos.length + ' SKU(s)...');
      for (i = 0; i < o.produtos.length; i++) {
        if (o.parou && o.parou()) throw new Error('interrompido');
        r = await pede('cortar', o.produtos[i]);
        /* sem resposta clara, o corte pode ter acontecido: tamb\u00e9m pede a devolu\u00e7\u00e3o */
        if (r.ok ? r.cortou : !r.intacto) mexidos.push(o.produtos[i]);
        if (r.ok && r.cortou) cortados.push(o.produtos[i]);
        /* outra aba está com o produto em 9 fotos: nem o TikTok nem as outras lojas podem sair daqui agora (Codex #2402) */
        if (r.ocupado) { if (o.presas) o.presas(o.produtos[i].rotulo); throw new Error(o.produtos[i].rotulo + ': ' + r.erro); }
        if (!r.ok) o.log('   ' + o.produtos[i].rotulo + ': vai com todas as fotos, e o TikTok pode recusar (' + r.erro + ')', 'aviso');
      }
      if (cortados.length) o.log('   ' + nomes(cortados) + ': s\u00f3 as 9 primeiras fotos v\u00e3o pro TikTok');
      return await o.exportar();
    } catch (e) { saiu = !!(e && e.saiu); throw e; } finally {
      /* PARAR ou tempo esgotado depois do pedido: o Bling pode seguir exportando sozinho, e devolver agora mandaria todas as fotos (Codex #2402). Quem devolve é a vigia do servidor */
      if (saiu && mexidos.length) { mexidos.forEach(function (p) { _presas[String(p.id)] = 1; }); if (o.presas) o.presas(nomes(mexidos)); o.log('   ' + nomes(mexidos) + ': o Bling pode ainda estar exportando, ent\u00e3o as fotos voltam sozinhas em at\u00e9 30 minutos.', 'aviso'); mexidos = []; }
      var faltou = [], voltou = [];
      for (i = 0; i < mexidos.length; i++) { r = await pede('devolver', mexidos[i]); for (var n = 0; n < 2 && !r.ok; n++) { await o.espera(5000); r = await pede('devolver', mexidos[i]); } if (!r.ok) faltou.push(mexidos[i]); else if (!r.nada && cortados.indexOf(mexidos[i]) >= 0) voltou.push(mexidos[i]); }
      if (voltou.length) o.log('   ' + nomes(voltou) + ': todas as fotos de volta no Bling', 'ok');
      faltou.forEach(function (p) { _presas[String(p.id)] = 1; });
      if (faltou.length && o.presas) o.presas(nomes(faltou));
      if (faltou.length) o.log('   ' + nomes(faltou) + ': ainda n\u00e3o consegui devolver as fotos. Elas est\u00e3o guardadas, e o servidor devolve sozinho em at\u00e9 30 minutos.', 'aviso');
    }
  }
  raiz.esteiraEhTikTok = esteiraEhTikTok; raiz.esteiraComNoveFotos = esteiraComNoveFotos; raiz.esteiraFotosPresas = esteiraFotosPresas;
  if (typeof module !== 'undefined' && module.exports) module.exports = { esteiraEhTikTok: esteiraEhTikTok, esteiraComNoveFotos: esteiraComNoveFotos, esteiraFotosPresas: esteiraFotosPresas };
})(typeof window !== 'undefined' ? window : globalThis);
