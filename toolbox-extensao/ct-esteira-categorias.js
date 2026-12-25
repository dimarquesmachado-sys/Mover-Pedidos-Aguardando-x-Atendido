/* ESTEIRA — A CATEGORIA DO BLING → O CÓDIGO DELA NO MERCADO LIVRE (Toolbox 2.1.42, 25/12/2026). O dono, com a grade aberta: "pq o categoria
   automática traz valores. mas se eu mudo pra categoria LIXAS, não" — e no Bling a Lixas TEM o vínculo (MLIVRE → ID na loja MLB236755).

   Até a 2.1.41 a grade pedia ao Bling UM vínculo, pelo número da loja e pelo número da categoria, e qualquer tropeço (endereço recusado,
   número da loja diferente, a lista da grade trazendo o número do vínculo no lugar do da categoria) virava "não tem". Agora:
     1. lê a lista INTEIRA de vínculos uma vez por grade e procura nela;
     2. se a página do Bling não entrega a lista, pede ao nosso servidor, que a lê pela API oficial (`<checkout>/categorias-ml`);
     3. "não consegui ler" e "não tem vínculo" são respostas DIFERENTES, e a tela diz qual foi e por quê.
   A busca: pelo número da categoria. O nome ("Descrição na loja") só vale quando o número não é de NENHUMA categoria da lista — categoria
   conhecida sem código do ML é "não tem vínculo", nunca o código de outra. Códigos diferentes pra mesma categoria: não escolhe. */
(function (raiz) {
  'use strict';
  var EH_ML = /^ML[A-Z]\d{1,12}$/, LIMITE = 100, MAX_PAGINAS = 30, FALHA_MS = 60000;
  var plano = function (s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().toLowerCase(); };

  /* uma linha da API do Bling → { id, loja, nome, codigo } | null */
  function linhaDoBling(x) {
    var id = x && x.categoriaProduto && x.categoriaProduto.id;
    if (!(Number(id) > 0)) return null;
    var cod = String(x.codigo == null ? '' : x.codigo).trim();
    return { id: String(id), loja: x.loja && x.loja.id != null ? String(x.loja.id) : '', nome: String(x.descricao == null ? '' : x.descricao), codigo: EH_ML.test(cod) ? cod : '' };
  }
  /* o volume da embalagem no cadastro do Bling, em cm³ (o Magalu cobra o frete pelo maior entre o peso e o cubado). Só com as três medidas
     e a unidade em centímetros (1, o padrão do Bling): fora disso, null */
  function esteiraVolumeCm3(d) {
    if (!d || Number(d.unidadeMedida) !== 1) return null;
    var v = Number(d.largura) * Number(d.altura) * Number(d.profundidade);
    return Number(d.largura) > 0 && Number(d.altura) > 0 && isFinite(v) && v > 0 ? Math.round(v) : null;
  }
  /* o código da categoria na lista → 'MLB…' | '' */
  function esteiraAcharCategoriaML(lista, idLoja, idCategoria, nome) {
    var id = String(idCategoria == null ? '' : idCategoria), n = plano(nome);
    var unico = function (l) {
      var daLoja = l.filter(function (x) { return x.loja === String(idLoja); }), c = [];
      (daLoja.length ? daLoja : l).forEach(function (x) { if (c.indexOf(x.codigo) < 0) c.push(x.codigo); });
      return c.length === 1 ? c[0] : '';
    };
    var comCodigo = lista.filter(function (x) { return x.codigo; });
    if (id && lista.some(function (x) { return x.id === id; })) return unico(comCodigo.filter(function (x) { return x.id === id; }));
    return n ? unico(comCodigo.filter(function (x) { return plano(x.nome) === n; })) : '';
  }

  /* amb: { pagina(n) → Promise do JSON do Bling (lança com o motivo), servidor() → Promise { ok, dados: { categorias } } | { ok:false, motivo },
     idLoja, agora } → { codigo(idCategoria, nome) → Promise '' | 'MLB…', motivo() → '' | por que a lista não veio } */
  function criarEsteiraCategorias(amb) {
    var guardada = null, falha = '';
    async function daPagina() {
      var l = [];
      for (var p = 1; p <= MAX_PAGINAS; p++) {
        var j = await amb.pagina(p), d = j && j.data;
        if (!Array.isArray(d)) throw new Error('respondeu sem a lista');
        d.forEach(function (x) { var y = linhaDoBling(x); if (y) l.push(y); });
        if (d.length < LIMITE) return l;
      }
      throw new Error('tem vínculos demais');
    }
    async function ler() {
      var porque = '';
      try { var l = await daPagina(); if (l.some(function (x) { return x.codigo; })) return l; porque = 'a lista veio sem nenhum código do Mercado Livre'; }
      catch (e) { porque = String((e && e.message) || e); }
      var r = null; try { r = await amb.servidor(); } catch (e) { r = null; }
      if (r && r.ok && r.dados && Array.isArray(r.dados.categorias)) return r.dados.categorias.filter(function (x) { return x && x.id; });
      throw new Error('a página do Bling: ' + porque + '; o nosso servidor: ' + ((r && r.motivo) || 'não respondeu'));
    }
    function lista() {
      if (guardada && !(guardada.falhou && amb.agora() - guardada.em > FALHA_MS)) return guardada.p;
      var eu = guardada = { em: amb.agora(), falhou: false, p: null };
      eu.p = ler().then(function (l) { falha = ''; return l; }, function (e) { falha = e.message; eu.falhou = true; eu.em = amb.agora(); return null; });
      return eu.p;
    }
    return {
      codigo: function (id, nome) { return lista().then(function (l) { return l ? esteiraAcharCategoriaML(l, amb.idLoja, id, nome) : ''; }); },
      motivo: function () { return falha; }
    };
  }

  raiz.esteiraVolumeCm3 = esteiraVolumeCm3; raiz.esteiraAcharCategoriaML = esteiraAcharCategoriaML; raiz.criarEsteiraCategorias = criarEsteiraCategorias;
  if (typeof module !== 'undefined' && module.exports) module.exports = { esteiraVolumeCm3: esteiraVolumeCm3, esteiraAcharCategoriaML: esteiraAcharCategoriaML, criarEsteiraCategorias: criarEsteiraCategorias };
})(typeof window !== 'undefined' ? window : globalThis);
