/* ESTEIRA — AS FOTOS DO BLING NOS ANÚNCIOS DO MERCADO LIVRE (Toolbox 2.1.62, 28/12/2026). O dono: as fotos novas do produto só iam pro anúncio entrando em cada um, na "nova experiência de
   anúncios", e clicando em sincronizar ("um por um"). Aqui: marca os SKUs na lista, um botão, e as fotos do produto vão pra todos os anúncios do ML de cada SKU, com o mesmo comando da
   tela do Bling (sincronizar informações do anúncio, só "imagens": preço, título e descrição não mudam).
   Antes, o servidor lê o produto e cada anúncio (lib/checkout/rotas-ml-anuncios-preco, /ml-anuncios-fotos). Não vai, e a tela diz por quê: produto sem foto ou com variações, anúncio de
   OUTRO SKU (vínculo errado no Bling), com variações, de catálogo, encerrado, ou que não deu pra ler. A pessoa vê a lista e confirma; o que ia ficar com MENOS fotos vem em primeiro.
   Depois, lê de novo: "trocou" é o Mercado Livre mostrando fotos diferentes das de antes, na quantidade certa. O "ok" do Bling sozinho não é dito como feito. */
(function (raiz) {
  'use strict';
  var POR_VEZ = 20;
  function igual(a, b) { return String(a || '').trim().toUpperCase() === String(b || '').trim().toUpperCase(); }
  function conta(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }
  function cortar(l, n) { return l.slice(0, n).concat(l.length > n ? ['\u2026 e mais ' + (l.length - n)] : []); }
  function mesmas(a, b) { return a.length === b.length && a.every(function (x, i) { return x === b[i]; }); }
  function esperado(x) { return x.limite ? Math.min(x.novas, x.limite) : x.novas; }

  /* os anúncios de um produto no vínculo do Bling, de qualquer tipo → [{ idLoja, multi, id }] */
  function esteiraAnunciosDasFotos(vinculos) {
    var out = [], visto = {};
    ((vinculos && vinculos.vinculosLojas) || []).forEach(function (v) {
      (v && Array.isArray(v.mercadolivre) ? v.mercadolivre : []).forEach(function (a) {
        var id = String((a && a.idProdutoLoja) || ''), multi = String((a && a.idMultiloja) || ''), loja = String(v.idLoja || '');
        if (!/^MLB\d{5,15}$/.test(id) || !/^[1-9]\d*$/.test(multi) || !/^[1-9]\d*$/.test(loja) || visto[id]) return;
        visto[id] = 1; out.push({ idLoja: loja, multi: multi, id: id });
      });
    });
    return out;
  }
  /* produtos: [{ id, rotulo }]; amb: { vinculos(id), consultar(ids, idProduto) → { ok, dados: { produto, anuncios } } | { ok: false, motivo }, andou(n, de), parou() }
     → { vai: [{ rotulo, idLoja, multi, id, antes, novas, limite, pausado }], fora: [{ rotulo, id?, motivo }] } */
  async function esteiraPlanoFotosML(produtos, amb) {
    var vai = [], fora = [], donos = {};
    for (var i = 0; i < produtos.length; i++) {
      if (amb.parou()) throw new Error('interrompido');
      var p = produtos[i], an = null, r; amb.andou(i + 1, produtos.length);
      try { an = esteiraAnunciosDasFotos(await amb.vinculos(p.id)); } catch (e) { fora.push({ rotulo: p.rotulo, motivo: 'o Bling n\u00e3o mostrou os an\u00fancios dele' }); continue; }
      if (!an.length) { fora.push({ rotulo: p.rotulo, motivo: 'n\u00e3o tem an\u00fancio do Mercado Livre ligado no Bling' }); continue; }
      for (var j = 0; j < an.length; j += POR_VEZ) {
        var parte = an.slice(j, j + POR_VEZ); try { r = await amb.consultar(parte.map(function (a) { return a.id; }), p.id); } catch (e) { r = null; }
        var d = r && r.ok && r.dados, pr = d && d.produto;
        if (!d || !pr || !pr.ok || !(pr.fotos > 0)) { fora.push({ rotulo: p.rotulo, motivo: pr && pr.ok ? 'est\u00e1 sem foto no Bling' : (pr && pr.erro) || (r && r.motivo) || 'o servidor n\u00e3o respondeu' }); break; }
        var nome = String(pr.sku || p.rotulo);
        parte.forEach(function (a) {
          var x = (d.anuncios || []).filter(function (y) { return y && y.id === a.id; })[0], motivo = '';
          if (!x || !x.ok || !Array.isArray(x.fotos)) motivo = 'n\u00e3o consegui conferir no Mercado Livre (' + ((x && x.erro) || 'sem resposta') + ')';
          else if (x.sku && !igual(x.sku, pr.sku)) motivo = 'no Mercado Livre ele \u00e9 do SKU ' + x.sku + ': o v\u00ednculo no Bling est\u00e1 errado';
          else if (x.impede && x.impede.length) motivo = x.impede.join(', ');
          else if (donos[a.id]) motivo = 'ele est\u00e1 ligado a dois dos produtos marcados';
          if (motivo) { fora.push({ rotulo: nome, id: a.id, motivo: motivo }); return; }
          donos[a.id] = 1; vai.push({ rotulo: nome, produto: p.id, idLoja: a.idLoja, multi: a.multi, id: a.id, antes: x.fotos, novas: pr.fotos, limite: x.limite || null, pausado: x.situacao === 'paused' });
        });
      }
    }
    return { vai: vai, fora: fora };
  }
  function esteiraForaFotosML(fora, n) { return cortar(fora.map(function (x) { return x.rotulo + (x.id ? ' ' + x.id : '') + ': ' + x.motivo; }), n || 10).join('\n'); }
  /* a pergunta antes de mandar: o que perde foto vem primeiro */
  function esteiraPerguntaFotosML(p) {
    var perde = function (x) { return esperado(x) < x.antes.length ? 1 : 0; }, l = p.vai.slice().sort(function (a, b) { return perde(b) - perde(a); });
    var t = 'MERCADO LIVRE: trocar as fotos de ' + conta(p.vai.length, 'an\u00fancio', 'an\u00fancios') + ' pelas do Bling AGORA?\nPre\u00e7o, t\u00edtulo e descri\u00e7\u00e3o n\u00e3o mudam.\n\n';
    t += cortar(l.map(function (x) { return (perde(x) ? '\u26A0 FICA COM MENOS FOTOS: ' : '') + x.rotulo + ' ' + x.id + ': ' + x.antes.length + ' \u2192 ' + conta(esperado(x), 'foto', 'fotos') + (x.limite && x.novas > x.limite ? ' (o Bling tem ' + x.novas + ', o Mercado Livre aceita ' + x.limite + ')' : '') + (x.pausado ? ' (pausado)' : ''); }), 15).join('\n');
    return t + (p.fora.length ? '\n\nN\u00C3O v\u00e3o:\n' + esteiraForaFotosML(p.fora) : '');
  }
  /* manda um por vez e confere. amb: { mudar(item) → { ok, erro? }, consultar, espera(ms), andou(n, de), parou() } → { certos, iguais, falhas: [{ …item, motivo }], naoFoi } */
  async function esteiraMandarFotosML(itens, amb) {
    var falta = [], certos = [], iguais = [], falhas = [], i, r;
    for (i = 0; i < itens.length && !amb.parou(); i++) {
      amb.andou(i + 1, itens.length); try { r = await amb.mudar(itens[i]); } catch (e) { r = { ok: false, erro: String((e && e.message) || e) }; }
      falta.push({ x: itens[i], erro: r && r.ok ? '' : (r && r.erro) || 'o Bling n\u00e3o respondeu', la: null });
    }
    /* o Mercado Livre baixa e processa as fotos: pode levar perto de um minuto */
    for (var n = 0, esperas = [4000, 8000, 15000, 30000]; n < esperas.length && falta.length; n++) {
      await amb.espera(esperas[n]); var sabe = {}, ids = falta.map(function (f) { return f.x.id; });
      for (i = 0; i < ids.length; i += POR_VEZ) { try { r = await amb.consultar(ids.slice(i, i + POR_VEZ)); } catch (e) { r = null; } ((r && r.ok && r.dados && r.dados.anuncios) || []).forEach(function (a) { if (a && a.ok && Array.isArray(a.fotos)) sabe[a.id] = a.fotos; }); }
      falta = falta.filter(function (f) { f.la = sabe[f.x.id] || null; if (f.la && !mesmas(f.la, f.x.antes) && f.la.length === esperado(f.x)) { certos.push(f.x); return false; } return true; });
    }
    falta.forEach(function (f) {
      if (f.la && !f.erro && mesmas(f.la, f.x.antes) && f.la.length === esperado(f.x)) { iguais.push(f.x); return; }
      falhas.push(Object.assign({}, f.x, { motivo: (f.erro ? f.erro + '; ' : '') + (!f.la ? 'n\u00e3o deu pra conferir no Mercado Livre' : mesmas(f.la, f.x.antes) ? 'no Mercado Livre as fotos seguem as de antes (' + f.la.length + ')' : 'no Mercado Livre ficou com ' + f.la.length + ' de ' + esperado(f.x) + ' fotos') }));
    });
    return { certos: certos, iguais: iguais, falhas: falhas, naoFoi: itens.length - certos.length - iguais.length - falhas.length };
  }
  /* a rodada inteira. amb: o de cima + { produtos, presas() → texto, log(m, tipo), confirmar(texto) } */
  async function esteiraFotosDoML(amb) {
    var L = amb.log, n; L('--- Fotos do Bling nos an\u00fancios do Mercado Livre ---');
    /* o SKU que está só com 9 fotos por causa do TikTok mandaria 9 pro Mercado Livre */
    var presas = await amb.presas(); if (presas) { L('N\u00e3o mandei: ' + presas + ' ainda est\u00e1 s\u00f3 com 9 fotos no Bling, da exporta\u00e7\u00e3o pro TikTok. Elas voltam sozinhas em at\u00e9 30 minutos.', 'erro'); return null; }
    var p = await esteiraPlanoFotosML(amb.produtos, Object.assign({}, amb, { andou: function (a, b) { amb.andou('Conferindo ' + a + '/' + b); } }));
    p.fora.forEach(function (x) { L('   \u2298 ' + esteiraForaFotosML([x]), 'aviso'); });
    if (!p.vai.length) { L('Nenhuma foto foi mandada.', 'aviso'); return null; }
    if (amb.parou() || !amb.confirmar(esteiraPerguntaFotosML(p))) { L('Nenhuma foto foi mandada.', 'aviso'); return null; }
    var r = await esteiraMandarFotosML(p.vai, Object.assign({}, amb, { andou: function (a, b) { amb.andou('Fotos ' + a + '/' + b); } }));
    r.certos.forEach(function (x) { n = esperado(x); L('   \u2714 ' + x.rotulo + ' ' + x.id + ': ' + conta(n, 'foto nova', 'fotos novas') + ' no Mercado Livre', 'ok'); });
    r.iguais.forEach(function (x) { L('   ? ' + x.rotulo + ' ' + x.id + ': o Bling aceitou, mas o Mercado Livre mostra as mesmas ' + conta(x.antes.length, 'foto', 'fotos') + ' de antes. Ou j\u00e1 eram estas, ou ainda n\u00e3o trocou: abra o an\u00fancio pra ver', 'aviso'); });
    r.falhas.forEach(function (x) { L('   \u2716 ' + x.rotulo + ' ' + x.id + ': ' + x.motivo, 'erro'); });
    if (r.naoFoi) L('   ' + conta(r.naoFoi, 'an\u00fancio n\u00e3o foi mandado', 'an\u00fancios n\u00e3o foram mandados') + ': voc\u00ea parou antes.', 'aviso');
    L('--- Fotos: ' + r.certos.length + ' de ' + p.vai.length + ' trocadas, conferido no Mercado Livre ---', r.certos.length === p.vai.length ? 'ok' : 'aviso');
    return r;
  }

  var tudo = { esteiraAnunciosDasFotos: esteiraAnunciosDasFotos, esteiraPlanoFotosML: esteiraPlanoFotosML, esteiraPerguntaFotosML: esteiraPerguntaFotosML, esteiraMandarFotosML: esteiraMandarFotosML, esteiraFotosDoML: esteiraFotosDoML };
  for (var k in tudo) raiz[k] = tudo[k];
  if (typeof module !== 'undefined' && module.exports) module.exports = tudo;
})(typeof window !== 'undefined' ? window : globalThis);
