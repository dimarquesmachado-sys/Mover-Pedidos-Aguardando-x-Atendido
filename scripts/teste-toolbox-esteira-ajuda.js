'use strict';
/* TOOLBOX 2.1.35 — A ESTEIRA NAS TRÊS EMPRESAS, COM 📖 AJUDA E 🩺 CONFERÊNCIA DA TELA DO BLING (23/12/2026).
   O dono: "tente incluir a extensão … é o esteira … cria um botão nele com Instruções tb … E q funcione pra Girassol, pra
   AMBTotal, enfim, lib" e "o Bling com certeza deve ter mudado desde q o esteira foi criado por nós".
   Código de PRODUÇÃO: toolbox-extensao/ct-esteira-ajuda.js (a conferência roda aqui com uma tela de mentira), tb-empresas.js,
   o manifest e o ct-esteira.js (lido: as peças e os botões que a ajuda cita têm que existir nele). */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const T = path.join(__dirname, '..', 'toolbox-extensao');
const A = require(path.join(T, 'ct-esteira-ajuda.js'));
const E = require(path.join(T, 'tb-empresas.js'));
const esteira = require('./_esteira').lerEsteira();
const esteiraLida = (esteira + fs.readFileSync(path.join(T, 'ct-esteira-geral.js'), 'utf8') + fs.readFileSync(path.join(T, 'ct-esteira-ml-novo.js'), 'utf8') /* 2.1.70: os botões da tela de anunciar moram lá */).replace(/\\u([0-9a-fA-F]{4})/g, (m, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\uD83D\\u[0-9A-Fa-f]{4}/g, '');
const manifesto = JSON.parse(fs.readFileSync(path.join(T, 'manifest.json'), 'utf8'));

/* ═══ 1. as três empresas têm a Esteira, e o portão continua sendo a ficha ═══ */
assert.deepStrictEqual(E.tbQuemTem('esteira'), ['girassol', 'good', 'amb'], 'a Esteira tem que acordar nas três empresas');
assert.ok(/if \(!v \|\| !v\.tb_empresa \|\| tbTem\(v\.tb_empresa, 'esteira'\)\) _bootEsteira\(\);/.test(esteira), 'o portão da Esteira deixou de ser a ficha da empresa');
assert.strictEqual(E.tbTem('empresa-que-nao-existe', 'esteira'), false);
assert.ok(!/girassol|ambtotal|\bgood\b|gimpo/i.test(esteira.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')), 'entrou nome de empresa no código da Esteira (ela lê as lojas e os depósitos da conta em que está)');

/* ═══ 2. o manifest: a ajuda carrega ANTES da Esteira, na mesma página; versão nova ═══ */
const bloco = manifesto.content_scripts.find((c) => (c.js || []).includes('ct-esteira.js'));
assert.ok(bloco, 'o ct-esteira.js saiu do manifest');
assert.ok(bloco.js.indexOf('ct-esteira-ajuda.js') !== -1 && bloco.js.indexOf('ct-esteira-ajuda.js') < bloco.js.indexOf('ct-esteira.js'), 'a ajuda tem que carregar antes da Esteira');
assert.ok(bloco.js.indexOf('tb-empresas.js') < bloco.js.indexOf('ct-esteira.js'));
const v = manifesto.version.split('.').map(Number);
assert.ok(v[0] > 2 || (v[0] === 2 && (v[1] > 1 || (v[1] === 1 && v[2] >= 35))), 'a versão da Toolbox não subiu (o dono confere no menu do ícone): ' + manifesto.version);
assert.ok(fs.existsSync(path.join(T, 'ct-esteira-ajuda.js')));

/* ═══ 3. o botão 📖 Ajuda no quadro da Esteira ═══ */
assert.ok(/btnAjuda\.addEventListener\('click'/.test(esteira) && /window\.esteiraAjudaAbrir\(\{ versao: VERSAO, empresa: _empresaDaToolbox, hookAtivo: function \(\) \{ return hookAtivo; \} \}\);/.test(esteira), 'o botão de ajuda não abre a ajuda');
assert.ok(/cabecalho\.appendChild\(btnAjuda\);/.test(esteira), 'o botão de ajuda não entra no cabeçalho do quadro');
assert.ok(/if \(typeof window\.esteiraAjudaAbrir !== 'function'\) \{ log\(/.test(esteira), 'sem a ajuda carregada o botão tem que avisar, não quebrar');

/* ═══ 4. as peças conferidas são as que a Esteira usa de verdade ═══ */
const NO_CODIGO = { botao_exportar: "'#exportarProdutosLojasVirtuais'", caixas_da_lista: "'marcadodatatable'", lista_de_lojas: "'#listaLojasAtivasModalExport'", lista_de_depositos: "'#listaDeposistosProduct'",
  vinculos_do_produto: "'#produto_loja_container'", salvar_vinculos: "'saveProductStore'", preco_do_vinculo: "'][preco]'", promocional_do_vinculo: "'][precoPromocional]'", arvore_de_categorias: "'_store'" };
assert.deepStrictEqual(A.PECAS.map((p) => p.id).sort(), Object.keys(NO_CODIGO).sort(), 'peça nova na conferência sem dizer onde a Esteira a usa (ou peça que saiu)');
for (const p of A.PECAS) {
  assert.ok(esteira.includes(NO_CODIGO[p.id]), 'a Esteira não usa mais ' + NO_CODIGO[p.id] + ' — a conferência de "' + p.nome + '" ficou conferindo peça errada');
  const nucleo = NO_CODIGO[p.id].replace(/'/g, '').replace(/^#/, '');
  assert.ok(p.sel.includes(nucleo), 'o seletor da conferência (' + p.sel + ') não é o da Esteira (' + nucleo + ')');
  assert.ok(['sempre', 'exportar', 'vinculo'].includes(p.quando));
}

/* ═══ 5. a conferência, com uma tela de mentira ═══ */
const tela = (tem) => ({ querySelectorAll: (sel) => { const x = tem[sel]; if (!x) return []; return x.map((ops) => ({ querySelectorAll: () => (ops || []).map((t) => ({ textContent: t })) })); } });
const S = Object.fromEntries(A.PECAS.map((p) => [p.id, p.sel]));
/* (a) só a lista de produtos, sem janela aberta: nada faltou — mas falta conferir as janelas */
let r = A.esteiraConferirTela(tela({ [S.botao_exportar]: [null], [S.caixas_da_lista]: [null, null, null] }), { versao: 'esteira v0.25.0', empresa: 'amb', hook: true });
assert.strictEqual(r.ok, true); assert.deepStrictEqual(r.faltando, []); assert.deepStrictEqual(r.janelas_fechadas, ['exportar', 'vinculo']); assert.strictEqual(r.tem_deposito_geral, null);
assert.ok(/Falta conferir com a janela "Exportar para lojas virtuais"/.test(r.resumo) && !/Todas as peças/.test(r.resumo), 'janela fechada não pode sair como "tudo no lugar"');
assert.deepStrictEqual(r.nao_apareceram, []);
assert.ok(/versão: esteira v0\.25\.0/.test(r.texto) && /empresa da Toolbox: amb/.test(r.texto) && /leitura das chamadas do Bling: ativa/.test(r.texto));
assert.ok(/\[ok\]\s+Caixinhas de marcar os produtos da lista — .* \(3\)/.test(r.texto) && /\[fechada\] Lista de lojas/.test(r.texto));
/* (b) o Bling mudou o botão de exportar: FALTOU, e o resumo manda copiar */
r = A.esteiraConferirTela(tela({ [S.caixas_da_lista]: [null] }), { hook: false });
assert.strictEqual(r.ok, false); assert.deepStrictEqual(r.faltando, ['Botão "Exportar para lojas virtuais" da lista de produtos']);
assert.ok(/NÃO acha 1 peça/.test(r.resumo) && /\[FALTOU\] Botão "Exportar/.test(r.texto));
/* (b2) Codex #1566: a leitura das chamadas é ADORMECIDA de propósito até o robô rodar — não é defeito e não manda recarregar */
assert.ok(/leitura das chamadas do Bling: adormecida \(normal/.test(r.texto) && !/recarregue/i.test(r.texto), 'a leitura adormecida não é defeito: recarregar não muda nada');
assert.ok(!/leitura das chamadas/.test(A.esteiraConferirTela(tela({}), {}).texto), 'sem saber o estado da leitura, não diz nada dela');
/* (c) tela vazia (outra página do Bling): as duas da lista faltam */
r = A.esteiraConferirTela(tela({}), {});
assert.strictEqual(r.ok, false); assert.strictEqual(r.faltando.length, 2);
/* (d) a janela de exportação aberta: as lojas e os depósitos da conta saem por nome; sem depósito "Geral", avisa */
r = A.esteiraConferirTela(tela({ [S.botao_exportar]: [null], [S.caixas_da_lista]: [null], [S.lista_de_lojas]: [['Shopee', '  Magalu  ', 'Amazon']], [S.lista_de_depositos]: [['Galpão', 'Full ML']] }), {});
assert.strictEqual(r.tem_deposito_geral, false); assert.deepStrictEqual(r.janelas_fechadas, ['vinculo']);
assert.ok(/não tem um depósito chamado exatamente "Geral"/.test(r.resumo), 'conta sem depósito Geral tem que ser avisada (a exportação para)');
assert.ok(/opções: Shopee \| Magalu \| Amazon/.test(r.texto) && /opções: Galpão \| Full ML/.test(r.texto));
/* (d2) Codex #1566: o critério é o do exportador (`resolverDeposito`): o nome INTEIRO. "Estoque Geral" não serve — a exportação pararia */
r = A.esteiraConferirTela(tela({ [S.lista_de_lojas]: [['Shopee']], [S.lista_de_depositos]: [['Estoque Geral', 'Geral 2']] }), {});
assert.strictEqual(r.tem_deposito_geral, false, '"Estoque Geral" não é o depósito Geral do exportador'); assert.ok(/ATENÇÃO/.test(r.resumo));
r = A.esteiraConferirTela(tela({ [S.lista_de_lojas]: [['Shopee']], [S.lista_de_depositos]: [['Full', '  GERAL ']] }), {});
assert.strictEqual(r.tem_deposito_geral, true);
assert.ok(esteira.includes("if (txt(selDep.options[i]).trim().toLowerCase() === DEPOSITO_PADRAO) {"), 'o exportador mudou o critério do depósito — acerte o `ehDepositoGeral` da ajuda junto');
for (const nome of ['Geral', ' geral ', 'GERAL', 'Estoque Geral', 'Geral 2', 'Gerais', '', null]) assert.strictEqual(A.ehDepositoGeral(nome), String(nome == null ? '' : nome).trim().toLowerCase() === 'geral', 'depósito "' + nome + '"');
/* o Geral depois da 60ª opção ainda conta (a lista mostrada é cortada; a conta não) */
r = A.esteiraConferirTela(tela({ [S.lista_de_depositos]: [Array.from({ length: 80 }, (_, i) => 'Dep ' + i).concat(['Geral'])] }), {});
assert.strictEqual(r.tem_deposito_geral, true);
/* (d3) Codex #1566: cada janela é julgada POR SI. A de exportação ABERTA sem a lista de depósitos = o Bling mudou (FALTOU) */
r = A.esteiraConferirTela(tela({ [S.botao_exportar]: [null], [S.caixas_da_lista]: [null], [S.lista_de_lojas]: [['Shopee']] }), {});
assert.strictEqual(r.ok, false); assert.deepStrictEqual(r.faltando, ['Lista de depósitos da janela de exportação']); assert.deepStrictEqual(r.janelas_fechadas, ['vinculo']);
assert.ok(/\[FALTOU\] Lista de depósitos/.test(r.texto) && /NÃO acha 1 peça\(s\) da tela do Bling/.test(r.resumo));
/* a dos vínculos ABERTA sem o botão de salvar = FALTOU; a de exportação continua "fechada" (não é falta) */
r = A.esteiraConferirTela(tela({ [S.botao_exportar]: [null], [S.caixas_da_lista]: [null], [S.vinculos_do_produto]: [null], [S.preco_do_vinculo]: [null], [S.promocional_do_vinculo]: [null], [S.arvore_de_categorias]: [null] }), {});
assert.strictEqual(r.ok, false); assert.deepStrictEqual(r.faltando, ['Botão de salvar os vínculos do produto']); assert.deepStrictEqual(r.janelas_fechadas, ['exportar']);
/* e o contrário: o botão de salvar na tela sem o quadro dos vínculos */
r = A.esteiraConferirTela(tela({ [S.salvar_vinculos]: [null] }), {});
assert.ok(r.faltando.includes('Quadro dos vínculos do produto com as lojas'));
/* a peça que depende do produto (preço de um vínculo, árvore de categorias) não é FALTA com a janela aberta: "não apareceu" */
r = A.esteiraConferirTela(tela({ [S.botao_exportar]: [null], [S.caixas_da_lista]: [null], [S.vinculos_do_produto]: [null], [S.salvar_vinculos]: [null] }), {});
assert.strictEqual(r.ok, true, 'produto sem vínculo não é o Bling mudado'); assert.deepStrictEqual(r.faltando, []);
assert.deepStrictEqual(r.nao_apareceram, ['Campo de preço de um vínculo', 'Campo de preço promocional de um vínculo', 'Caixinhas das categorias de uma loja']);
assert.ok(/3 peça\(s\) da janela dos vínculos não apareceram/.test(r.resumo) && /\[não apareceu\] Campo de preço de um vínculo/.test(r.texto));
assert.deepStrictEqual(A.PECAS.filter((p) => p.depende).map((p) => p.id), ['preco_do_vinculo', 'promocional_do_vinculo', 'arvore_de_categorias']);
r = A.esteiraConferirTela(tela({ [S.botao_exportar]: [null], [S.caixas_da_lista]: [null], [S.lista_de_lojas]: [['Shopee']], [S.lista_de_depositos]: [['Geral', 'Full']] }), {});
assert.strictEqual(r.tem_deposito_geral, true); assert.ok(!/ATENÇÃO/.test(r.resumo));
/* (e) tudo na tela: só aí diz que está tudo no lugar */
const tudo = {}; for (const p of A.PECAS) tudo[p.sel] = [p.opcoes ? ['Geral'] : null];
r = A.esteiraConferirTela(tela(tudo), {});
assert.strictEqual(r.ok, true); assert.deepStrictEqual(r.janelas_fechadas, []); assert.deepStrictEqual(r.nao_apareceram, []); assert.ok(/Todas as peças/.test(r.resumo));
/* (f) a tela que estoura ao ser consultada não derruba a conferência — a peça sai como não achada */
r = A.esteiraConferirTela({ querySelectorAll: () => { throw new Error('seletor inválido'); } }, {});
assert.strictEqual(r.ok, false);
/* (g) lista de opções enorme é cortada */
r = A.esteiraConferirTela(tela({ [S.lista_de_lojas]: [Array.from({ length: 200 }, (_, i) => 'Loja ' + i)] }), {});
assert.strictEqual(r.linhas.find((l) => l.id === 'lista_de_lojas').opcoes.length, 60);

/* ═══ 6. as instruções citam botões que existem na Esteira ═══ */
const citados = new Set();
for (const [, linhas] of A.INSTRUCOES) for (const l of linhas) for (const m of l.matchAll(/"([^"]+)"/g)) citados.add(m[1]);
const NAO_E_BOTAO = new Set(['Geral', 'Conferir a tela do Bling', 'Salvar']);
for (const c of citados) { if (NAO_E_BOTAO.has(c)) continue; assert.ok(esteiraLida.includes(c), 'as instruções citam o botão "' + c + '", que não existe na Esteira'); }
assert.ok(citados.has('EXPORTAR MARKETPLACES') && citados.has('Ler marketplaces do Bling') && citados.has('Sincronizar preços') && citados.size >= 9);
/* Codex #1566: o 3º modo do salvar da grade NÃO exporta — grava e lista; a exportação é outro clique. A ajuda tem que dizer */
const todas = A.INSTRUCOES.map((x) => x[1].join(' ')).join(' ');
assert.ok(citados.has('Salvar e listar p/ exportar') && citados.has('Salvar + Sincronizar Preços') && /"Salvar e listar p\/ exportar" NÃO exporta sozinho/.test(todas) && !/reexportar o produto inteiro/.test(todas), 'a ajuda promete exportação que o salvar da grade não faz');
assert.ok(/modo === 'exportar'\) \{[\s\S]{0,900}Selecione na listagem e use "EXPORTAR MARKETPLACES"/.test(esteira), 'o 3º modo do salvar da grade mudou (passou a exportar?) — acerte a ajuda');
assert.ok(/nome tem que ser exatamente esse/.test(todas));
assert.ok(esteiraLida.includes("DEPOSITO_PADRAO = 'geral'"), 'as instruções dizem que o depósito é o Geral — a Esteira mudou');
assert.ok(/mercado\\s\*shops\|\^\\s\*mlivre/.test(esteira), 'as instruções dizem que ML e MercadoShops ficam fora da grade — a Esteira mudou');

console.log('✓ Toolbox: a Esteira acorda nas três empresas; 📖 Ajuda no quadro; a conferência da tela diz o que faltou, o que está fechado e se há depósito Geral; as instruções citam botões que existem');
