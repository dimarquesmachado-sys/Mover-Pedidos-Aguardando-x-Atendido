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
const esteira = fs.readFileSync(path.join(T, 'ct-esteira.js'), 'utf8');
const esteiraLida = esteira.replace(/\\u([0-9a-fA-F]{4})/g, (m, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\uD83D\\u[0-9A-Fa-f]{4}/g, '');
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
  vinculos_do_produto: "'#produto_loja_container'", salvar_vinculos: "'saveProductStore'", preco_do_vinculo: "'][preco]'", promocional_do_vinculo: "'][precoPromocional]'", arvore_de_categorias: "'#treeCategorias'" };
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
assert.ok(/versão: esteira v0\.25\.0/.test(r.texto) && /empresa da Toolbox: amb/.test(r.texto) && /leitura das chamadas do Bling: ativa/.test(r.texto));
assert.ok(/\[ok\]\s+Caixinhas de marcar os produtos da lista — .* \(3\)/.test(r.texto) && /\[fechada\] Lista de lojas/.test(r.texto));
/* (b) o Bling mudou o botão de exportar: FALTOU, e o resumo manda copiar */
r = A.esteiraConferirTela(tela({ [S.caixas_da_lista]: [null] }), { hook: false });
assert.strictEqual(r.ok, false); assert.deepStrictEqual(r.faltando, ['Botão "Exportar para lojas virtuais" da lista de produtos']);
assert.ok(/NÃO acha 1 peça/.test(r.resumo) && /\[FALTOU\] Botão "Exportar/.test(r.texto) && /NÃO ativa \(recarregue/.test(r.texto));
/* (c) tela vazia (outra página do Bling): as duas da lista faltam */
r = A.esteiraConferirTela(tela({}), {});
assert.strictEqual(r.ok, false); assert.strictEqual(r.faltando.length, 2);
/* (d) a janela de exportação aberta: as lojas e os depósitos da conta saem por nome; sem depósito "Geral", avisa */
r = A.esteiraConferirTela(tela({ [S.botao_exportar]: [null], [S.caixas_da_lista]: [null], [S.lista_de_lojas]: [['Shopee', '  Magalu  ', 'Amazon']], [S.lista_de_depositos]: [['Galpão', 'Full ML']] }), {});
assert.strictEqual(r.tem_deposito_geral, false); assert.deepStrictEqual(r.janelas_fechadas, ['vinculo']);
assert.ok(/não tem um depósito com "Geral" no nome/.test(r.resumo), 'conta sem depósito Geral tem que ser avisada (a exportação para)');
assert.ok(/opções: Shopee \| Magalu \| Amazon/.test(r.texto) && /opções: Galpão \| Full ML/.test(r.texto));
r = A.esteiraConferirTela(tela({ [S.botao_exportar]: [null], [S.caixas_da_lista]: [null], [S.lista_de_lojas]: [['Shopee']], [S.lista_de_depositos]: [['Geral', 'Full']] }), {});
assert.strictEqual(r.tem_deposito_geral, true); assert.ok(!/ATENÇÃO/.test(r.resumo));
/* (e) tudo na tela: só aí diz que está tudo no lugar */
const tudo = {}; for (const p of A.PECAS) tudo[p.sel] = [p.opcoes ? ['Geral'] : null];
r = A.esteiraConferirTela(tela(tudo), {});
assert.strictEqual(r.ok, true); assert.deepStrictEqual(r.janelas_fechadas, []); assert.ok(/Todas as peças/.test(r.resumo));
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
assert.ok(esteiraLida.includes("DEPOSITO_PADRAO = 'geral'"), 'as instruções dizem que o depósito é o Geral — a Esteira mudou');
assert.ok(/mercado\\s\*shops\|\^\\s\*mlivre/.test(esteira), 'as instruções dizem que ML e MercadoShops ficam fora da grade — a Esteira mudou');

console.log('✓ Toolbox 2.1.35: a Esteira acorda nas três empresas; 📖 Ajuda no quadro; a conferência da tela diz o que faltou, o que está fechado e se há depósito Geral; as instruções citam botões que existem');
