/* ESTEIRA — O PREÇO DO MERCADO LIVRE PELA GRADE (Toolbox 2.1.61, 28/12/2026). O dono: "se a gente colocar clássico ou premium aqui dentro da grade, dentro de MLivre, isso também
   deveria refletir lá dentro do nova experiência de anúncio … às vezes a gente pode ter 1 clássico e 1 premium, mas às vezes a gente pode ter 2 clássicos, 2 premium, 4 clássicos".
   O preço digitado vai pra TODOS os anúncios daquele tipo ligados ao SKU, com o mesmo comando do lápis de preço da tela do Bling (muda no Bling e no Mercado Livre na hora).
   Antes de mandar, o servidor lê cada anúncio no Mercado Livre (lib/checkout/rotas-ml-anuncios-preco). Não vai, e a tela diz por quê: o anúncio com OUTRO SKU (vínculo errado no
   Bling), em promoção, com variação, com preço automático, de outro tipo, ou que não deu pra ler. A pessoa vê a lista "de → para" e confirma. Depois, lê de novo e diz como ficou.
   Aqui é a conta e a ordem, sem tela: o scripts/teste-toolbox-esteira-ml-preco.js roda de verdade. */
(function (raiz) {
  'use strict';
  var TIPO = { gold_special: 'c', gold_pro: 'p' }, CAMPO = { c: 'precoC', p: 'precoP' }, NOME = { c: 'Cl\u00e1ssico', p: 'Premium' }, POR_VEZ = 20, MUDANCA_MAX = 0.5;
  function cent(n) { return Math.round(n * 100) / 100; }
  function reais(n) { return 'R$ ' + Number(n).toFixed(2).replace('.', ','); }
  function igual(a, b) { return String(a || '').trim().toUpperCase() === String(b || '').trim().toUpperCase(); }
  function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }

  /* os an\u00fancios do SKU no v\u00ednculo do Bling (a mesma consulta da grade) \u2192 [{ multi, id, tipo: 'c'|'p', preco, publicado }] */
  function esteiraAnunciosML(vinculo, precoNum) {
    var l = vinculo && vinculo.mercadolivre; if (!Array.isArray(l)) return [];
    return l.map(function (a) {
      var n = a && precoNum(a.preco), t = a && TIPO[a.modalidade], id = String((a && a.idProdutoLoja) || ''), multi = String((a && a.idMultiloja) || '');
      return t && /^MLB\d+$/.test(id) && /^[1-9]\d*$/.test(multi) ? { multi: multi, id: id, tipo: t, preco: n > 0 ? cent(n) : null, publicado: String(a.adStatus) === '1' } : null;
    }).filter(Boolean);
  }
  function doTipo(ml, t) { return ((ml && ml.an) || []).filter(function (a) { return a.tipo === t; }); }
  /* p\u00f5e os an\u00fancios na linha: o pre\u00e7o de cada tipo come\u00e7a no do an\u00fancio dele (o publicado primeiro) */
  function esteiraPorAnunciosML(ml, anuncios, idLoja) {
    if (!ml || !anuncios.length) return ml;
    ml.an = anuncios; ml.idLoja = String(idLoja || ''); ml.mexeu = {};
    ['c', 'p'].forEach(function (t) { var l = doTipo(ml, t).filter(function (a) { return a.preco > 0; }), a = l.filter(function (x) { return x.publicado; })[0] || l[0]; if (a) ml[CAMPO[t]] = a.preco; });
    ml.ini = { c: ml.precoC, p: ml.precoP };
    return ml;
  }
  /* 2.1.63 (o dono, 28/12: "é bom se puder clonar preço também, entrar naquilo que a gente faz já pros outros marketplaces"): igualar, copiar, colar e reajustar valem também pro Cl\u00e1ssico
     e pro Premium, com ou sem an\u00fancio. Aqui s\u00f3 a grade muda: quem manda \u00e9 o Salvar, que mostra a lista "de \u2192 para". precos: { c, p } \u2192 quantos tipos mudaram */
  function esteiraPorPrecoML(ml, precos) {
    var n = 0; if (!ml) return n;
    ['c', 'p'].forEach(function (t) { var v = Number(precos[t]); if (!(v > 0)) return; ml[CAMPO[t]] = cent(v); if (doTipo(ml, t).length) ml.mexeu[t] = true; n++; });
    return n;
  }
  /* o tipo tem an\u00fancios com pre\u00e7os diferentes, e a pessoa ainda n\u00e3o disse um pre\u00e7o s\u00f3 pra eles? Reajustar juntaria todos no do 1\u00ba: um subiria e o outro desceria */
  function misturado(ml, t) { var l = doTipo(ml, t); return !!l.length && !ml.mexeu[t] && ml[CAMPO[t]] === ml.ini[t] && l.some(function (a) { return a.preco !== ml.ini[t]; }); }
  /* reaj(v) \u2192 v novo. \u2192 { n, misturados } */
  function esteiraReajustarML(ml, reaj) {
    var r = { n: 0, misturados: 0 }; if (!ml) return r;
    ['c', 'p'].forEach(function (t) { if (!(ml[CAMPO[t]] > 0)) return; if (misturado(ml, t)) { r.misturados++; return; } var x = {}; x[t] = reaj(ml[CAMPO[t]]); r.n += esteiraPorPrecoML(ml, x); });
    return r;
  }
  /* quantos an\u00fancios de verdade ficariam com outro pre\u00e7o */
  function esteiraTrocasNoML(ml, preco) { return ((ml && ml.an) || []).filter(function (a) { return a.preco !== cent(Number(preco)); }).length; }
  /* o que a coluna diz de cada tipo */
  function esteiraRotuloML(ml, t) {
    var l = doTipo(ml, t); if (!l.length) return { conta: '', titulo: 'Sem an\u00fancio ' + NOME[t] + ' deste SKU no Bling: aqui \u00e9 s\u00f3 simula\u00e7\u00e3o' };
    return { conta: ' (' + l.length + ')', titulo: 'Ao salvar, muda ' + (l.length === 1 ? 'o an\u00fancio ' : 'os ' + l.length + ' an\u00fancios ') + NOME[t] + ' no Bling e no Mercado Livre: ' + l.map(function (a) { return a.id + (a.preco ? ' ' + reais(a.preco) : ''); }).join(', ') };
  }
  /* as mudan\u00e7as da grade \u2192 [{ sku, nome, custo, tipo, preco, idLoja, anuncios }] */
  function esteiraMudancasML(linhas) {
    var out = [];
    (linhas || []).forEach(function (row) {
      var ml = row.ml; if (!ml || !ml.an) return;
      ['c', 'p'].forEach(function (t) {
        var v = Number(ml[CAMPO[t]]), l = doTipo(ml, t); if (!l.length || !(v > 0)) return; v = cent(v);
        if (v === ml.ini[t] ? !(ml.mexeu[t] && l.some(function (a) { return a.preco !== v; })) : false) return;
        out.push({ sku: row.sku, nome: row.nome, custo: row.custo, tipo: t, preco: v, idLoja: ml.idLoja, anuncios: l });
      });
    });
    return out;
  }
  /* pergunta ao servidor como cada an\u00fancio est\u00e1. consultar(ids) \u2192 { ok, dados: { anuncios } } | { ok: false, motivo } \u2192 { id: leitura } */
  async function ler(ids, consultar) {
    var sabe = {}, i, r, parte;
    for (i = 0; i < ids.length; i += POR_VEZ) {
      parte = ids.slice(i, i + POR_VEZ); try { r = await consultar(parte); } catch (e) { r = null; }
      parte.forEach(function (id) { sabe[id] = { ok: false, erro: (r && r.motivo) || 'o servidor n\u00e3o respondeu' }; });
      if (r && r.ok && r.dados && Array.isArray(r.dados.anuncios)) r.dados.anuncios.forEach(function (a) { if (a && sabe[a.id]) sabe[a.id] = a; });
    }
    return sabe;
  }
  /* \u2192 { vai: [{ sku, tipo, idLoja, multi, id, de, para }], fora: [{ sku, tipo, id, motivo }] } */
  async function esteiraPlanoML(mudancas, consultar) {
    var ids = [], vai = [], fora = [];
    mudancas.forEach(function (m) { m.anuncios.forEach(function (a) { if (ids.indexOf(a.id) < 0) ids.push(a.id); }); });
    var sabe = await ler(ids, consultar), donos = {};
    mudancas.forEach(function (m) {
      m.anuncios.forEach(function (a) {
        var x = sabe[a.id], motivo = '';
        if (!x || !x.ok) motivo = 'n\u00e3o consegui conferir no Mercado Livre (' + ((x && x.erro) || 'sem resposta') + ')';
        else if (x.sku && !igual(x.sku, m.sku)) motivo = 'no Mercado Livre ele \u00e9 do SKU ' + x.sku + ': o v\u00ednculo no Bling est\u00e1 errado';
        else if (TIPO[x.tipo] !== m.tipo) motivo = 'no Mercado Livre ele n\u00e3o \u00e9 ' + NOME[m.tipo];
        else if (x.impede && x.impede.length) motivo = x.impede.join(', ');
        else if (!(x.preco > 0)) motivo = 'o Mercado Livre n\u00e3o disse o pre\u00e7o dele';
        else if (Math.abs(m.preco - x.preco) > x.preco * MUDANCA_MAX) motivo = 'de ' + reais(x.preco) + ' pra ' + reais(m.preco) + ' \u00e9 mudan\u00e7a grande demais: confira o n\u00famero';
        else if (donos[a.id]) motivo = 'ele est\u00e1 ligado a dois produtos desta grade';
        if (motivo) { fora.push({ sku: m.sku, tipo: m.tipo, id: a.id, motivo: motivo }); return; }
        donos[a.id] = 1;
        if (cent(x.preco) === m.preco && a.preco === m.preco) return;   /* j\u00e1 est\u00e1 assim nos dois lugares */
        vai.push({ sku: m.sku, tipo: m.tipo, idLoja: m.idLoja, multi: a.multi, id: a.id, de: cent(x.preco), para: m.preco, pausado: x.situacao === 'paused' });
      });
    });
    return { vai: vai, fora: fora };
  }
  function linhaDe(x) { return x.sku + ' ' + NOME[x.tipo] + ' ' + x.id + ': '; }
  function cortar(l, n) { return l.slice(0, n).concat(l.length > n ? ['\u2026 e mais ' + (l.length - n)] : []); }
  /* a pergunta antes de mandar */
  function esteiraPerguntaML(p) {
    var t = 'MERCADO LIVRE: mudar o pre\u00e7o de ' + plural(p.vai.length, 'an\u00fancio', 'an\u00fancios') + ' AGORA?\n\n' + cortar(p.vai.map(function (x) { return linhaDe(x) + reais(x.de) + ' \u2192 ' + reais(x.para) + (x.pausado ? ' (pausado)' : ''); }), 15).join('\n');
    return t + (p.fora.length ? '\n\nN\u00c3O v\u00e3o mudar:\n' + esteiraForaML(p.fora) : '');
  }
  function esteiraForaML(fora) { return cortar(fora.map(function (x) { return linhaDe(x) + x.motivo; }), 10).join('\n'); }

  /* manda um por vez e confere lendo o Mercado Livre. mudar(item) \u2192 { ok, erro? }; andou(feitos, total) \u2192 { certos: [item], falhas: [{ …item, motivo }] } */
  async function esteiraGravarML(itens, amb) {
    var certos = [], falhas = [], falta = [], i, r, sabe;
    for (i = 0; i < itens.length; i++) {
      amb.andou(i + 1, itens.length); try { r = await amb.mudar(itens[i]); } catch (e) { r = { ok: false, erro: String((e && e.message) || e) }; }
      var erro = r && r.ok ? '' : (r && r.erro) || 'o Bling n\u00e3o respondeu';
      /* o Mercado Livre j\u00e1 estava nesse pre\u00e7o e s\u00f3 o Bling estava velho: a leitura do ML n\u00e3o prova nada, quem diz \u00e9 o Bling (Codex #2424) */
      if (erro && itens[i].de === itens[i].para) { falhas.push(Object.assign({}, itens[i], { motivo: erro + '; no Mercado Livre j\u00e1 est\u00e1 a ' + reais(itens[i].para) + ', e o Bling segue com o pre\u00e7o antigo' })); continue; }
      falta.push({ item: itens[i], erro: erro });
    }
    /* sem resposta ou com erro, tamb\u00e9m confere: pode ter entrado. O Mercado Livre pode levar uns segundos */
    for (var n = 0, esperas = [2000, 5000, 12000]; n < esperas.length && falta.length; n++) {
      await amb.espera(esperas[n]); sabe = await ler(falta.map(function (f) { return f.item.id; }), amb.consultar);
      falta = falta.filter(function (f) { var x = sabe[f.item.id]; f.la = x && x.ok ? x.preco : null; if (x && x.ok && cent(x.preco) === f.item.para) { certos.push(f.item); return false; } return true; });
    }
    falta.forEach(function (f) { falhas.push(Object.assign({}, f.item, { motivo: (f.erro ? f.erro + '; ' : '') + (f.la != null ? 'no Mercado Livre ele ainda est\u00e1 a ' + reais(f.la) : 'n\u00e3o deu pra conferir no Mercado Livre') })); });
    return { certos: certos, falhas: falhas };
  }
  /* a foto do "cancelar tudo" recebe s\u00f3 os pre\u00e7os confirmados: cancelar n\u00e3o mostra de volta o pre\u00e7o que j\u00e1 mudou l\u00e1 (Codex #2424) */
  function esteiraGravouNaFoto(foto, certos) {
    var foi = {}; certos.forEach(function (x) { foi[x.id] = x.para; });
    (foto || []).forEach(function (row) { var ml = row.ml; if (!ml || !ml.an || !ml.an.some(function (a) { return foi[a.id]; })) return; ml.an.forEach(function (a) { if (foi[a.id]) a.preco = foi[a.id]; }); esteiraPorAnunciosML(ml, ml.an, ml.idLoja); });
  }
  /* o que gravou vira o ponto de partida: salvar de novo n\u00e3o manda outra vez */
  function esteiraGravouML(linhas, certos) {
    var foi = {}; certos.forEach(function (x) { foi[x.id] = x.para; });
    linhas.forEach(function (row) { var ml = row.ml; if (!ml || !ml.an) return; ml.an.forEach(function (a) { if (foi[a.id]) a.preco = foi[a.id]; }); ['c', 'p'].forEach(function (t) { var l = doTipo(ml, t); if (l.length && l.every(function (a) { return a.preco === cent(Number(ml[CAMPO[t]])); })) { ml.ini[t] = cent(Number(ml[CAMPO[t]])); ml.mexeu[t] = false; } }); });
  }

  /* 2.1.70 \u2014 o an\u00fancio foi EXCLU\u00cdDO pela tela de anunciar: sai da linha (da grade e da c\u00f3pia de desfazer: sen\u00e3o o "cancelar tudo" o traria de volta, e o salvar mandaria pre\u00e7o
     pra um an\u00fancio que n\u00e3o existe mais \u2014 Codex #2513). O tipo que ficou sem an\u00fancio volta a ser s\u00f3 simula\u00e7\u00e3o, e nada dele fica por salvar \u2192 true se tirou */
  function esteiraTirarAnuncioML(ml, id) {
    if (!ml || !Array.isArray(ml.an)) return false; var antes = ml.an.length; ml.an = ml.an.filter(function (a) { return a.id !== id; }); if (ml.an.length === antes) return false;
    ['c', 'p'].forEach(function (t) { if (!doTipo(ml, t).length && ml.mexeu) ml.mexeu[t] = false; }); return true;
  }
  var tudo = { esteiraTirarAnuncioML: esteiraTirarAnuncioML, esteiraAnunciosML: esteiraAnunciosML, esteiraPorAnunciosML: esteiraPorAnunciosML, esteiraPorPrecoML: esteiraPorPrecoML, esteiraReajustarML: esteiraReajustarML, esteiraTrocasNoML: esteiraTrocasNoML, esteiraRotuloML: esteiraRotuloML, esteiraMudancasML: esteiraMudancasML, esteiraPlanoML: esteiraPlanoML, esteiraPerguntaML: esteiraPerguntaML, esteiraForaML: esteiraForaML, esteiraGravarML: esteiraGravarML, esteiraGravouML: esteiraGravouML, esteiraGravouNaFoto: esteiraGravouNaFoto };
  for (var k in tudo) raiz[k] = tudo[k];
  if (typeof module !== 'undefined' && module.exports) module.exports = tudo;
})(typeof window !== 'undefined' ? window : globalThis);
