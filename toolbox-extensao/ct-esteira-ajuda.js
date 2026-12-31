/* ─────────────────────────────────────────────────────────────────────────────
   ESTEIRA DO BLING — 📖 INSTRUÇÕES E 🩺 CONFERÊNCIA DA TELA (Toolbox 2.1.35, 23/12/2026)

   O dono: "tente incluir a extensão q a gente chegou a fazer um dia pra exportar produtos no marketplace pelo Bling … é o
   esteira … cria um botão nele com Instruções tb, pq se precisar de Ajuda, dá pra dar um confere. E q funcione pra Girassol,
   pra AMBTotal, enfim, lib" e "o Bling com certeza deve ter mudado desde q o esteira foi criado por nós".

   A Esteira já mora na Toolbox desde 28/08 (ct-esteira.js); só acordava na Girassol. Com a 2.1.35 ela acorda nas três
   (tb-empresas.js) e ganha, no cabeçalho do quadro, o botão 📖 Ajuda, que abre esta peça:

     · 📖 INSTRUÇÕES — o passo a passo e o que cada botão faz, com as palavras dos botões.
     · 🩺 CONFERIR A TELA DO BLING — a Esteira é um robô que clica na tela do Bling: se o Bling troca um botão ou uma
       lista de lugar, ela para de achar. A conferência procura CADA peça de que a Esteira depende e diz qual achou, qual
       não achou e qual só aparece com uma janela do Bling aberta. Não clica em nada e não manda nada pra lugar nenhum: o
       resultado fica na tela, com um botão de copiar. Não tem senha nem dado de cliente — só o nome das peças, das lojas
       e dos depósitos da conta.

   Arquivo à parte porque o ct-esteira.js já passou do teto de ~3.000 linhas (dívida anterior a esta mudança): nada novo
   entra nele além do botão. Carregado ANTES do ct-esteira.js (manifest). `esteiraConferirTela(doc)` não usa nada do
   navegador além do `doc` que recebe — roda no teste (scripts/teste-toolbox-esteira-ajuda.js).
   ───────────────────────────────────────────────────────────────────────────── */
(function (raiz) {
  'use strict';

  /* as peças da tela do Bling de que a Esteira depende — os MESMOS seletores do ct-esteira.js (o teste confere que cada um
     ainda está lá: seletor que mudar na Esteira e não aqui derruba o teste).
     `quando`: 'sempre' = tem que estar na lista de produtos; as outras só existem com aquela janela do Bling aberta.
     `depende`: a peça só aparece conforme o produto (vínculo já criado, árvore de categorias aberta) — sem ela na janela
     ABERTA não dá pra dizer que o Bling mudou: sai como "não apareceu", nunca como falta. */
  var PECAS = [
    { id: 'botao_exportar', nome: 'Botão "Exportar para lojas virtuais" da lista de produtos', sel: '#exportarProdutosLojasVirtuais', quando: 'sempre' },
    { id: 'caixas_da_lista', nome: 'Caixinhas de marcar os produtos da lista', sel: '[id^="marcadodatatable"]', quando: 'sempre', varios: true },
    { id: 'lista_de_lojas', nome: 'Lista de lojas da janela de exportação', sel: '#listaLojasAtivasModalExport', quando: 'exportar', opcoes: true },
    { id: 'lista_de_depositos', nome: 'Lista de depósitos da janela de exportação', sel: '#listaDeposistosProduct', quando: 'exportar', opcoes: true },
    { id: 'vinculos_do_produto', nome: 'Quadro dos vínculos do produto com as lojas', sel: '#produto_loja_container', quando: 'vinculo' },
    { id: 'salvar_vinculos', nome: 'Botão de salvar os vínculos do produto', sel: '#saveProductStore', quando: 'vinculo' },
    { id: 'preco_do_vinculo', nome: 'Campo de preço de um vínculo', sel: '[id^="vinculoLoja["][id$="][preco]"]', quando: 'vinculo', varios: true, depende: true },
    { id: 'promocional_do_vinculo', nome: 'Campo de preço promocional de um vínculo', sel: '[id^="vinculoLoja["][id$="][precoPromocional]"]', quando: 'vinculo', varios: true, depende: true },
    /* 2.1.65: quem lia a árvore (#treeCategorias) saiu por falta de uso; o que a Esteira toca é a caixinha da categoria, `<categoria>_store<loja>` */
    { id: 'arvore_de_categorias', nome: 'Caixinhas das categorias de uma loja', sel: 'input[id*="_store"]', quando: 'vinculo', varios: true, depende: true },
  ];
  var JANELA = { exportar: 'a janela "Exportar para lojas virtuais" (marque 1 produto e clique em exportar)', vinculo: 'a janela dos vínculos de um produto (abra um produto, aba das lojas)' };

  function textoDe(el) { return String((el && (el.textContent || el.innerText)) || '').replace(/\s+/g, ' ').trim(); }

  /* o MESMO critério do `resolverDeposito` do ct-esteira.js: o nome inteiro, sem espaço nas pontas, sem ligar pra maiúscula.
     "Estoque Geral" NÃO serve — a exportação pararia (Codex #1566). */
  function ehDepositoGeral(t) { return String(t == null ? '' : t).trim().toLowerCase() === 'geral'; }

  /* a conferência: só LÊ o `doc`. Devolve { ok, faltando, janelas_fechadas, nao_apareceram, tem_deposito_geral, linhas,
     resumo, texto }. Cada janela do Bling é julgada POR SI (Codex #1566): está ABERTA quando alguma peça dela está na tela —
     aí a peça obrigatória que não está é FALTA (o Bling mudou); com a janela fechada, é "abra e confira de novo". */
  function esteiraConferirTela(doc, extra) {
    extra = extra || {};
    var linhas = [], faltando = [], aberta = {}, fechadas = [], naoApareceram = [];
    for (var i = 0; i < PECAS.length; i++) {
      var p = PECAS[i], achados = [];
      try { achados = Array.prototype.slice.call(doc.querySelectorAll(p.sel) || []); } catch (e) { achados = []; }
      var linha = { id: p.id, nome: p.nome, seletor: p.sel, quando: p.quando, achou: achados.length > 0, quantos: achados.length };
      if (p.opcoes && achados.length) {
        var ops = [];
        try { ops = Array.prototype.slice.call(achados[0].querySelectorAll('option') || []).map(textoDe).filter(Boolean); } catch (e2) { ops = []; }
        linha.opcoes = ops.slice(0, 60);
        if (p.id === 'lista_de_depositos') linha.tem_geral = ops.some(ehDepositoGeral);   // em TODAS as opções, não só nas 60 mostradas
      }
      if (linha.achou) aberta[p.quando] = true;
      linhas.push(linha);
    }
    for (var n = 0; n < linhas.length; n++) {
      var l0 = linhas[n], p0 = PECAS[n];
      if (l0.achou) l0.estado = 'ok';
      else if (p0.quando === 'sempre' || (aberta[p0.quando] && !p0.depende)) { l0.estado = 'FALTOU'; faltando.push(p0.nome); }
      else if (aberta[p0.quando]) { l0.estado = 'nao apareceu'; naoApareceram.push(p0.nome); }
      else { l0.estado = 'janela fechada'; if (fechadas.indexOf(p0.quando) === -1) fechadas.push(p0.quando); }
    }
    /* o depósito que a exportação usa: a Esteira só exporta com um depósito chamado "Geral" (senão ela PARA — exportaria o
       estoque de outro depósito). Com a lista de depósitos na tela, dá pra dizer já se esta conta tem. */
    var dep = null;
    for (var j = 0; j < linhas.length; j++) if (linhas[j].id === 'lista_de_depositos' && linhas[j].achou) dep = linhas[j];
    var temGeral = dep ? dep.tem_geral === true : null;
    var resumo = faltando.length
      ? 'A Esteira NÃO acha ' + faltando.length + ' peça(s) da tela do Bling — o Bling pode ter mudado. Copie o resultado e mande pra quem cuida do sistema.'
      : (fechadas.length ? 'O que está na tela está como a Esteira espera. Falta conferir com ' + fechadas.map(function (q) { return JANELA[q]; }).join(' e com ') + ' aberta: abra e clique em conferir de novo.'
        : 'Todas as peças obrigatórias da tela do Bling de que a Esteira depende estão no lugar.');
    if (naoApareceram.length) resumo += ' ' + naoApareceram.length + ' peça(s) da janela dos vínculos não apareceram — elas dependem do produto (vínculo já criado, categorias abertas): confira num produto que já tenha vínculo com alguma loja.';
    if (temGeral === false) resumo += ' ATENÇÃO: esta conta não tem um depósito chamado exatamente "Geral" — a exportação vai parar (de propósito) em vez de usar outro depósito.';
    /* a leitura das chamadas do Bling é ADORMECIDA de propósito: só acorda quando o robô de preenchimento roda. Adormecida
       não é defeito, e recarregar a página não muda nada (Codex #1566) — e a conferência não a acorda: ela só olha. */
    var t = ['Esteira do Bling — conferência da tela', (extra.versao ? 'versão: ' + extra.versao : ''), (extra.empresa ? 'empresa da Toolbox: ' + extra.empresa : ''),
      (extra.hook === true ? 'leitura das chamadas do Bling: ativa' : extra.hook === false ? 'leitura das chamadas do Bling: adormecida (normal — só acorda quando o robô de preenchimento roda)' : ''), resumo, '']
      .filter(function (x, k) { return x !== '' || k === 5; });
    var MARCA = { ok: '[ok]', FALTOU: '[FALTOU]', 'nao apareceu': '[não apareceu]', 'janela fechada': '[fechada]' };
    for (var m = 0; m < linhas.length; m++) {
      var l = linhas[m];
      t.push(MARCA[l.estado] + ' ' + l.nome + ' — ' + l.seletor + (l.achou && l.quantos > 1 ? ' (' + l.quantos + ')' : '') +
        (l.opcoes ? '\n          opções: ' + (l.opcoes.length ? l.opcoes.join(' | ') : '(nenhuma)') : ''));
    }
    return { ok: faltando.length === 0, faltando: faltando, janelas_fechadas: fechadas, nao_apareceram: naoApareceram, tem_deposito_geral: temGeral, linhas: linhas, resumo: resumo, texto: t.join('\n') };
  }

  /* as instruções: [título, [linhas]] — os nomes entre aspas são os dos botões da Esteira (o teste confere que existem) */
  var INSTRUCOES = [
    ['O que é', ['A Esteira exporta os produtos selecionados pra vários marketplaces de uma vez, pela própria tela do Bling, e cuida dos preços de cada loja.',
      'Ela é um robô que clica no Bling por você: deixe a aba do Bling aberta e na frente enquanto ela trabalha.']],
    ['Exportar produtos', ['1. Na lista de produtos do Bling, marque os produtos (as caixinhas da esquerda).',
      '2. Abra a Esteira (o botão flutuante "EXPORTAÇÃO SKUs") e clique em "Ler marketplaces do Bling" — ela lê as lojas desta conta.',
      '3. Marque os marketplaces que quer e clique em "EXPORTAR MARKETPLACES". Ela faz um por um e escreve no quadro o que deu certo e o que deu erro.',
      '4. "PARAR" interrompe: o que já foi exportado fica; os próximos não vão.',
      'O depósito é sempre o "Geral" — o nome tem que ser exatamente esse. Se a conta não tiver, a Esteira para e avisa — não exporta o estoque de outro depósito.']],
    ['Antes de exportar', ['"Conferir vínculos" mostra, sem exportar nada, quais produtos ainda não têm vínculo (✖) em cada marketplace, e quais estão vinculados mas sem categoria (⚠): esses o marketplace costuma recusar. A categoria se escolhe na "GRADE DE PREÇOS".',
      '"Planilha preenchimento" baixa a planilha do que falta; preencha e use "Subir planilha preenchida" — o robô preenche os vínculos no Bling.']],
    ['Preços', ['"GRADE DE PREÇOS" abre em outra aba o custo, o preço e a margem de cada marketplace ("margens" mostra taxas, frete e imposto; MKTP é o lucro com o marketplace entregando, FLEX com o nosso motoboy): dá pra copiar o preço de uma loja pras outras e reajustar vários de uma vez.',
      'No "Salvar" da grade você escolhe: "Salvar" (só grava no Bling), "Salvar + Sincronizar Preços" (grava e empurra só o preço) ou "Salvar e listar p/ exportar".',
      'O "Salvar e listar p/ exportar" NÃO exporta sozinho: ele grava e escreve no quadro os SKUs — marque-os na lista de produtos e clique em "EXPORTAR MARKETPLACES".',
      '"Sincronizar estoque" manda pros marketplaces marcados o estoque que está no Bling, sempre do depósito Geral. O Bling processa em segundo plano: o resultado sai no quadro de processos dele, no canto da tela.',
      '"📷 Fotos pro ML" troca as fotos de todos os anúncios do Mercado Livre dos SKUs marcados pelas que estão no Bling. Preço, título e descrição não mudam. Antes ele mostra a lista, e depois confere no Mercado Livre.',
      '"Sincronizar preços" empurra pros marketplaces marcados o preço que JÁ está salvo no Bling, sem reexportar foto nem atributo.',
      'No Mercado Livre, o preço do Clássico e do Premium vai pra todos os anúncios daquele tipo do SKU ao salvar, depois de você confirmar a lista. MercadoShops fica fora.']],
    ['Na grade', ['Abrir a grade minimiza este quadro sozinho. "Ver a lista do Bling" recolhe a grade sem perder nada (preços digitados, marcados, origem) e um botão no canto a traz de volta.',
      'Marque os produtos (as caixinhas) e use "1 · Reajustar": digite o valor, escolha R$ ou % e clique em "aplicar". Em "marketplaces" você escolhe em quais lojas a ação vale.',
      'Todas as linhas de uma vez, no alto da tabela: "+ ativar geral" ativa as lojas que faltam em todos os SKUs, e "copiar pras outras", em cima de cada loja, copia o preço de cada linha naquela loja pras outras lojas ativadas da mesma linha. Se houver SKU marcado, vale só nos marcados. O Mercado Livre recebe junto, no Clássico e no Premium; pra deixar ele de fora, escolha só as outras lojas em "marketplaces".',
      'Pra copiar um produto pros outros: "definir origem", clique na linha do produto modelo, marque os destinos e "colar nos marcados". "tirar origem" desmarca o modelo.',
      '"📢 Anunciar" (em cada produto, na coluna do Mercado Livre, ou em cima, pros marcados) cadastra anúncio novo: confira a categoria, escreva os títulos e clique no botão verde Publicar: ele cria o anúncio no Bling, confere e publica no Mercado Livre de uma vez (só para no meio se o Bling guardou diferente do que está na tela). A tela mostra o que existe de verdade deste produto no Bling e no Mercado Livre, com a situação de agora (ativo, pausado, baixando as fotos). "Excluir" tira o anúncio dos dois lugares (não tem volta) e libera o tipo pra publicar de novo; "+ Publicar outro" faz mais um do mesmo tipo. O que você preenche fica salvo sozinho (e no botão "💾 Salvar"): dá pra parar no meio e continuar depois, neste ou em outro computador. A categoria já vem sugerida quando a casa anunciou um produto parecido (o kit de 10 e o de 15): confira e troque se não for. Abaixo de R$ 79 o frete grátis é escolha da loja: em "Frete grátis", marque o tipo (Clássico, Premium) em que quer oferecer — ao lado aparece quanto a loja paga de envio por venda com ele e sem ele. Desmarcado, como sempre foi. De R$ 79 pra cima o Mercado Livre obriga, e já vai ligado.',
      'O custo é lido do Bling toda vez que a grade abre. Corrigiu um custo com ela aberta? Clique em "Ler custos de novo", no alto.',
      '"cancelar tudo" joga fora tudo o que ainda não foi salvo e volta a grade aos valores do Bling, sem marcados e sem origem.']],
    ['O quadro', ['Arraste pelo título pra mover; puxe qualquer borda ou canto pra aumentar ou encolher. Pequeno, o conteúdo rola — nada some.',
      'O "—" minimiza: sobra só o botão flutuante, que também pode ser arrastado.']],
    ['Cuidados', ['Depois de salvar preço, confira um produto no Bling: o preço e o promocional têm que estar como você digitou.',
      'Se o quadro disser que não achou alguma coisa na tela, use "Conferir a tela do Bling" aqui embaixo e mande o resultado.',
      '"Resultado JSON" baixa o relatório completo da última rodada — é o que serve pra investigar um erro.']],
  ];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* abre o quadro de ajuda por cima do Bling (só desenha; fecha no ✕, no fundo ou no Esc) */
  function esteiraAjudaAbrir(extra) {
    extra = extra || {};
    var doc = raiz.document;
    var velho = doc.getElementById('esteiraAjuda');
    if (velho) { velho.remove(); return; }
    var fundo = doc.createElement('div');
    fundo.id = 'esteiraAjuda';
    fundo.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.55);display:flex;align-items:flex-start;justify-content:center;padding:12px;overflow:auto;font:13px/1.45 system-ui,Segoe UI,Arial,sans-serif;';
    var q = doc.createElement('div');
    q.style.cssText = 'background:#0d1117;color:#e6edf3;border:1px solid #30363d;border-radius:8px;max-width:680px;width:100%;padding:12px 14px;box-sizing:border-box;';
    var h = '<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px"><b style="flex:1;font-size:15px">📖 Esteira do Bling — instruções</b>' +
      '<span style="opacity:.6;font-size:11px">' + esc(extra.versao || '') + '</span><button id="esteiraAjudaX" style="cursor:pointer;border:0;border-radius:5px;background:#30363d;color:#fff;padding:2px 9px">✕</button></div>';
    for (var i = 0; i < INSTRUCOES.length; i++) {
      h += '<div style="margin:8px 0 2px;font-weight:700;color:#58a6ff">' + esc(INSTRUCOES[i][0]) + '</div>';
      for (var k = 0; k < INSTRUCOES[i][1].length; k++) h += '<div style="margin:1px 0">' + esc(INSTRUCOES[i][1][k]) + '</div>';
    }
    h += '<div style="margin:10px 0 4px;border-top:1px solid #30363d;padding-top:8px;display:flex;align-items:center;gap:8px;flex-wrap:wrap"><b style="color:#58a6ff">🩺 O Bling mudou?</b>' +
      '<button id="esteiraAjudaConferir" style="cursor:pointer;border:0;border-radius:5px;background:#1f6feb;color:#fff;padding:3px 10px;font-weight:700">Conferir a tela do Bling</button>' +
      '<button id="esteiraAjudaCopiar" style="cursor:pointer;border:0;border-radius:5px;background:#30363d;color:#fff;padding:3px 10px;display:none">Copiar o resultado</button></div>' +
      '<div style="opacity:.75;font-size:12px">Só olha a tela: não clica em nada e não envia nada. Pra conferir as janelas, deixe-as abertas atrás deste quadro e clique de novo.</div>' +
      '<pre id="esteiraAjudaSaida" style="display:none;white-space:pre-wrap;word-break:break-word;background:#010409;border:1px solid #30363d;border-radius:6px;padding:8px;margin:6px 0 0;font:12px/1.4 ui-monospace,Consolas,monospace;max-height:40vh;overflow:auto"></pre>';
    q.innerHTML = h;
    fundo.appendChild(q);
    doc.body.appendChild(fundo);
    var fechar = function () { fundo.remove(); doc.removeEventListener('keydown', noEsc, true); };
    var noEsc = function (ev) { if (ev.key === 'Escape') fechar(); };
    doc.addEventListener('keydown', noEsc, true);
    fundo.addEventListener('click', function (ev) { if (ev.target === fundo) fechar(); });
    doc.getElementById('esteiraAjudaX').addEventListener('click', fechar);
    var saida = doc.getElementById('esteiraAjudaSaida'), btnCopiar = doc.getElementById('esteiraAjudaCopiar');
    doc.getElementById('esteiraAjudaConferir').addEventListener('click', function () {
      var hook = typeof extra.hookAtivo === 'function' ? !!extra.hookAtivo() : null;
      var r = esteiraConferirTela(doc, { versao: extra.versao, empresa: extra.empresa, hook: hook });
      saida.textContent = r.texto; saida.style.display = ''; saida.style.borderColor = r.ok ? '#238636' : '#da3633';
      btnCopiar.style.display = '';
    });
    btnCopiar.addEventListener('click', function () {
      var txt = saida.textContent || '';
      var feito = function () { btnCopiar.textContent = 'Copiado ✓'; setTimeout(function () { btnCopiar.textContent = 'Copiar o resultado'; }, 1800); };
      try { raiz.navigator.clipboard.writeText(txt).then(feito, function () { btnCopiar.textContent = 'Não copiou — selecione o texto'; }); }
      catch (e) { btnCopiar.textContent = 'Não copiou — selecione o texto'; }
    });
  }

  raiz.esteiraConferirTela = esteiraConferirTela;
  raiz.esteiraAjudaAbrir = esteiraAjudaAbrir;
  if (typeof module !== 'undefined' && module.exports) module.exports = { ehDepositoGeral: ehDepositoGeral, esteiraConferirTela: esteiraConferirTela, esteiraAjudaAbrir: esteiraAjudaAbrir, PECAS: PECAS, INSTRUCOES: INSTRUCOES, JANELA: JANELA };
})(typeof window !== 'undefined' ? window : globalThis);
