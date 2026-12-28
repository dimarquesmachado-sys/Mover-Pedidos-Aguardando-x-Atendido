/* ESTEIRA — O QUADRO DOS VÍNCULOS (Toolbox 2.1.55, 28/12/2026). O dono, com o quadro na tela: "Vínculos · somente os marcados p/ exportar tá mto esmagado
   esse texto e nem sei daonde é, melhor pfavor". O título dividia a linha com três botões e virava seis linhas de uma palavra, e não dizia o que era.

   Agora: o título sozinho na linha, uma frase dizendo o que foi conferido, a tabela, o que cada sinal quer dizer e, embaixo, os botões.
   E no mesmo print a exportação do K5G tinha sido recusada por falta de CATEGORIA com o quadro todo verde: o vínculo existia, a categoria não. O SKU com
   vínculo e sem categoria sai com ⚠, e o registro avisa antes de exportar. Só avisa: quem decide é a pessoa.

   2.1.58, no mesmo dia, o dono: "Magalu não tem categoria, então você pode tirar esse alerta aí" · "teria que ficar verde só se realmente a exportação foi concluída com sucesso
   … é só uma conferência, mas conferência do que? … Era legal ter esse visual do que realmente exportou". Exportando, o quadro acompanha a rodada: cada SKU em cada marketplace
   espera, vai, e só fica ✔ quando o Bling respondeu que foi. O que o Bling não disse de qual SKU era sai com "?", nunca com ✔. */
(function (raiz) {
  'use strict';
  function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }

  /* as categorias marcadas do produto, por loja do Bling (o mesmo campo que a grade lê) → { idLoja: nome } | null = a resposta não trouxe as categorias */
  function esteiraCategoriasDoProduto(resposta) {
    var lista = resposta && resposta.vinculosCategoriasLojas, marcadas = {};
    if (!Array.isArray(lista)) return null;
    lista.forEach(function (item) {
      var l = Array.isArray(item) ? item : (item && typeof item === 'object' ? Object.keys(item).map(function (k) { return item[k]; }) : []);
      l.forEach(function (c) {
        if (!c || typeof c !== 'object' || !c.descricao) return;
        var id = String(c.idCategoriaProdutoLoja == null ? '' : c.idCategoriaProdutoLoja);
        if (id && id !== '0') marcadas[String(c.idLoja == null ? '' : c.idLoja)] = String(c.descricao);
      });
    });
    return marcadas;
  }
  /* o que o produto tem naquela loja: 'nao' (sem vínculo) | 'sem_categoria' | 'ok'. Não deu pra ler as categorias, ou não sei o id da loja: 'ok', como antes */
  function esteiraSituacaoDoVinculo(temVinculo, categorias, idLoja) {
    if (!temVinculo) return 'nao';
    return categorias && idLoja && !categorias[idLoja] ? 'sem_categoria' : 'ok';
  }
  /* a loja usa a categoria do Bling? O Magalu, não */
  function esteiraPedeCategoria(loja) { return !/magalu|magazine\s*luiza/i.test(String(loja || '')); }
  /* de qual destes SKUs o texto fala: o SKU inteiro, não um pedaço de outro ("E14-5W" está dentro de "2xE14-5W"). Nenhum ou mais de um → null (Codex #2385) */
  function esteiraSkuDoTexto(texto, skus) {
    var t = String(texto || ''), achou = [];
    (skus || []).forEach(function (s) {
      if (!s || achou.indexOf(s) >= 0) return;
      var rx = new RegExp('(^|[^\\w\\-./])' + s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\w\\-/]|\\.\\w)');
      if (rx.test(t)) achou.push(s);
    });
    return achou.length === 1 ? achou[0] : null;
  }
  /* o que aconteceu com cada SKU mandado, pelo resultado do marketplace → { sku: { e: 'foi' | 'erro' | 'nao_sei', motivo } } */
  function esteiraResultadoPorSku(r) {
    var saida = {}, enviados = (r && r.skusEnviados) || [], itens = (r && r.itensErro) || [], comErro = {}, soltos = 0;
    itens.forEach(function (it) { if (enviados.indexOf(it.sku) >= 0) { if (!comErro[it.sku]) comErro[it.sku] = it.motivo; } else soltos++; });
    var achados = Object.keys(comErro).length, geral = String((r && (r.detalheLimpo || r.detalhe)) || '').slice(0, 200);
    enviados.forEach(function (sku) {
      if (comErro[sku]) saida[sku] = { e: 'erro', motivo: comErro[sku] };
      else if (r.status === 'OK' && (!r.sucesso || r.sucesso >= enviados.length)) saida[sku] = { e: 'foi', motivo: '' };
      else if (r.status === 'PARCIAL' && r.sucesso > 0 && !soltos && achados > 0 && achados === r.erro && r.sucesso + r.erro === enviados.length) saida[sku] = { e: 'foi', motivo: '' };
      else if (r.status === 'ERRO' && !(r.sucesso > 0) && !achados) saida[sku] = { e: 'erro', motivo: geral };
      else saida[sku] = { e: 'nao_sei', motivo: geral };
    });
    return saida;
  }
  /* [sinal, cor, o que quer dizer] */
  var SINAIS = { foi: ['\u2714', '#7ee787', 'exportado: o marketplace confirmou'], erro: ['\u2716', '#ff7b72', 'recusado: passe o mouse pra ver o motivo'], nao_sei: ['?', '#f0b429', 'n\u00e3o deu pra saber: confira no Bling'],
    indo: ['\u23F3', '#fff', 'exportando agora'], espera: ['\u25CB', '#8b93a5', 'ainda n\u00e3o foi'], sem_categoria: ['\u26A0', '#f0b429', 'ainda n\u00e3o foi, e est\u00e1 sem categoria: o marketplace pode recusar'], sem_vinculo: ['\u2014', '#8b93a5', 'sem v\u00ednculo: n\u00e3o \u00e9 exportado'] };
  function esteiraSinalDaCelula(check, p, mk, exportando) {
    var tem = p.tem[mk], semCat = !!(p.semCategoria && p.semCategoria[mk]);
    if (!exportando) return !tem ? ['n\u00e3o', '#ff7b72', 'n\u00e3o tem v\u00ednculo com ' + mk] : semCat ? ['sim \u26A0', '#f0b429', 'tem v\u00ednculo, mas est\u00e1 sem categoria em ' + mk] : ['sim', '#c9cdd6', 'tem v\u00ednculo com ' + mk];
    var x = check.andou && check.andou[mk], q = x && x !== 'indo' && x[p.rotulo], k = !tem ? 'sem_vinculo' : x === 'indo' ? 'indo' : q ? q.e : semCat ? 'sem_categoria' : 'espera';
    return [SINAIS[k][0], SINAIS[k][1], mk + ': ' + (q && q.motivo ? q.motivo : SINAIS[k][2]), k];
  }
  /* os SKUs que vão sem categoria naquela loja */
  function esteiraSemCategoria(check, loja) { return check.produtos.filter(function (p) { return p.tem[loja] && p.semCategoria && p.semCategoria[loja]; }).map(function (p) { return p.rotulo; }); }
  function esteiraAvisoSemCategoria(loja, skus) {
    return '[SEM CATEGORIA] ' + loja + ': ' + skus.slice(0, 6).join(', ') + (skus.length > 6 ? ' e mais ' + (skus.length - 6) : '') + '. O marketplace costuma recusar. Escolha a categoria na GRADE DE PRE\u00c7OS, salve e exporte de novo.';
  }
  /* o marketplace recusou por falta de categoria? → o que fazer | '' */
  function esteiraDicaDaRecusa(motivo) {
    return /(vincul\w*|obrigat\w*)[\s\S]{0,60}categoria|categoria multiloja/i.test(String(motivo || '')) ? 'Falta a categoria deste marketplace: abra a GRADE DE PRE\u00c7OS, escolha a categoria do SKU nessa coluna, salve e exporte de novo.' : '';
  }

  function esteiraTextosDosVinculos(check, exportando) {
    var n = check.produtos.length, m = check.marcadas.length;
    if (!exportando) {
      var faltaCat = check.marcadas.some(function (mk) { return esteiraSemCategoria(check, mk).length; });
      return { titulo: 'Quem tem v\u00ednculo no Bling', frase: 'S\u00f3 confer\u00eancia, nada foi exportado: ' + plural(n, 'SKU', 'SKUs') + ' em ' + (m === 1 ? 'todos os marketplaces (1)' : 'todos os ' + m + ' marketplaces') + '.',
        legenda: [['sim', '#c9cdd6', 'tem v\u00ednculo: d\u00e1 pra exportar'], ['n\u00e3o', '#ff7b72', 'sem v\u00ednculo: n\u00e3o seria exportado']].concat(faltaCat ? [['\u26A0', '#f0b429', 'sem categoria: o marketplace pode recusar']] : []) };
    }
    var conta = { foi: 0, erro: 0, nao_sei: 0 }, total = 0, usados = {};
    check.produtos.forEach(function (p) { check.marcadas.forEach(function (mk) { var k = esteiraSinalDaCelula(check, p, mk, true)[3]; usados[k] = 1; if (k !== 'sem_vinculo') total++; if (k in conta) conta[k]++; }); });
    return { titulo: check.acabou ? 'Resultado da exporta\u00e7\u00e3o' : 'Exportando',
      frase: conta.foi + ' de ' + plural(total, 'envio confirmado', 'envios confirmados') + (conta.erro ? ', ' + plural(conta.erro, 'recusado', 'recusados') : '') + (conta.nao_sei ? ', ' + conta.nao_sei + ' sem resposta clara' : '') + ' (' + plural(n, 'SKU', 'SKUs') + ' em ' + plural(m, 'marketplace', 'marketplaces') + ').',
      legenda: ['foi', 'erro', 'nao_sei', 'indo', 'espera', 'sem_categoria', 'sem_vinculo'].filter(function (k) { return usados[k]; }).map(function (k) { return SINAIS[k]; }) };
  }

  /* desenha o quadro dentro de `caixa`. o: { exportando, marcarSoComVinculo(), planilha(), fechar() } */
  function esteiraDesenharVinculos(caixa, check, o) {
    var doc = caixa.ownerDocument, t = esteiraTextosDosVinculos(check, !!o.exportando);
    var el = function (tag, css, texto) { var e = doc.createElement(tag); if (css) e.style.cssText = css; if (texto != null) e.textContent = texto; return e; };
    var botao = function (texto, titulo, cor, clique) { var b = el('button', 'flex:0 0 auto;white-space:nowrap;cursor:pointer;border:0;border-radius:5px;background:' + cor + ';color:#fff;padding:4px 10px;font-size:11px;font-weight:bold;', texto); b.title = titulo; b.addEventListener('click', clique); return b; };
    var rolou = caixa._rola ? caixa._rola.scrollTop : 0, deLado = caixa._rola ? caixa._rola.scrollLeft : 0;
    caixa.textContent = '';
    var topo = el('div', 'display:flex;align-items:center;gap:8px;');
    topo.appendChild(el('span', 'flex:1;min-width:0;font-weight:bold;font-size:13px;', t.titulo));
    topo.appendChild(botao('\u2715', 'Fechar este quadro', '#30363d', o.fechar));
    caixa.appendChild(topo);
    caixa.appendChild(el('div', 'font-size:12px;color:#c9cdd6;margin:2px 0 6px;', t.frase));

    var rola = el('div', 'max-height:45vh;overflow:auto;'), tab = el('table', 'border-collapse:collapse;font-size:12px;width:100%;color:#fff;'), cab = el('tr');
    cab.appendChild(el('th', 'text-align:left;padding:3px 8px 3px 4px;position:sticky;top:0;background:#161622;', 'SKU'));
    check.marcadas.forEach(function (mk) { var th = el('th', 'padding:3px 3px;font-size:11px;position:sticky;top:0;background:#161622;white-space:nowrap;text-align:center;', mk.length > 12 ? mk.slice(0, 11) + '.' : mk); th.title = mk; cab.appendChild(th); });
    tab.appendChild(cab);
    check.produtos.forEach(function (p) {
      var tr = el('tr'), sku = el('td', 'padding:3px 8px 3px 4px;border-top:1px solid #262636;white-space:nowrap;max-width:140px;overflow:hidden;text-overflow:ellipsis;', p.rotulo);
      sku.title = p.nome; tr.appendChild(sku);
      check.marcadas.forEach(function (mk) {
        var s = esteiraSinalDaCelula(check, p, mk, !!o.exportando);
        var td = el('td', 'padding:3px 4px;text-align:center;white-space:nowrap;border-top:1px solid #262636;font-weight:bold;color:' + s[1] + ';', s[0]); td.title = p.rotulo + ' \u00b7 ' + s[2]; tr.appendChild(td);
      });
      tab.appendChild(tr);
    });
    rola.appendChild(tab); caixa.appendChild(rola); caixa._rola = rola;

    var leg = el('div', 'font-size:11px;line-height:1.5;color:#9aa2b1;margin-top:6px;');
    t.legenda.forEach(function (l) { var d = el('div'); d.appendChild(el('b', 'color:' + l[1] + ';', l[0])); d.appendChild(doc.createTextNode(' ' + l[2])); leg.appendChild(d); });
    caixa.appendChild(leg);
    var acoes = el('div', 'display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;');
    acoes.appendChild(botao('\u2714 Marcar s\u00f3 com v\u00ednculo', 'Na lista de marketplaces, deixa marcados s\u00f3 os que t\u00eam v\u00ednculo com pelo menos 1 destes SKUs', '#2ea043', o.marcarSoComVinculo));
    acoes.appendChild(botao('\u2B07 Planilha', 'Baixa este quadro em planilha (abre no Excel): SKU x marketplace', '#1f6feb', o.planilha));
    caixa.appendChild(acoes);
    caixa.style.display = 'block';
    rola.scrollTop = rolou; rola.scrollLeft = deLado;
  }

  var tudo = { esteiraCategoriasDoProduto: esteiraCategoriasDoProduto, esteiraSituacaoDoVinculo: esteiraSituacaoDoVinculo, esteiraSemCategoria: esteiraSemCategoria, esteiraPedeCategoria: esteiraPedeCategoria, esteiraSkuDoTexto: esteiraSkuDoTexto, esteiraResultadoPorSku: esteiraResultadoPorSku, esteiraSinalDaCelula: esteiraSinalDaCelula, esteiraAvisoSemCategoria: esteiraAvisoSemCategoria,
    esteiraDicaDaRecusa: esteiraDicaDaRecusa, esteiraTextosDosVinculos: esteiraTextosDosVinculos, esteiraDesenharVinculos: esteiraDesenharVinculos };
  for (var k in tudo) raiz[k] = tudo[k];
  if (typeof module !== 'undefined' && module.exports) module.exports = tudo;
})(typeof window !== 'undefined' ? window : globalThis);
