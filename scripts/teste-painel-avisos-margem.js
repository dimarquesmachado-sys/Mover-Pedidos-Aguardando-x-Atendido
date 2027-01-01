'use strict';
/* 18/11 e 28/12 — OS AVISOS SAEM DE DENTRO DOS CARDS DE CIMA (a tela única das três empresas).

   18/11, com o "Ano" da AMB na tela: "olha os dizeres laranjas abaixo do botão card lá superior, fica mto feio estranho pra
   visualização". Eram dois parágrafos laranja dentro do Lucro Bruto; viraram uma linha curta, com o texto numa faixa embaixo.
   28/12, a mesma tela: a linha saía cortada ("ver por c"), a frase das 51 linhas ficava "meio cortado atrás" do alto grudado, e o
   detalhe das taxas tinha sete linhas dentro do card — "tenta criar um gifzinho de alerta ou de balão de mensagem, q qdo clica,
   aí sim mostra a mensagem toda, senão ó como fica, totalmente desproporcional em relação ao restante dos demais cards".

   Agora: no canto do card, o balãozinho (laranja e balançando = há o que conferir; azul = só detalhe); o clique abre a
   mensagem inteira por cima da página. Nenhum aviso some: sem abrir, o balão laranja continua dizendo que há.

   O QUE SE PROVA (as funções de PRODUÇÃO, recortadas da tela gerada de cada empresa):
   A. os avisos da margem: os textos, palavra por palavra, com os números do print do dono; sem histórico, tudo real → nenhum;
   B. os cards (o trecho de produção): Lucro Bruto, Impostos e Custo com o texto só no balão, e sem balão quando não há o que dizer;
   C. o balão: nasce fechado; o clique abre com o texto inteiro, no lugar do botão e dentro da tela; o segundo clique, o ✕, clicar
      fora, Esc e correr a fileira fecham; os cards refeitos levam o texto novo; o aviso que some fecha o balão;
   D. a página: o render acompanha o balão, a faixa antiga saiu, e o aviso logo abaixo do alto grudado não fica mais atrás dele.
   (O card Taxas e Fretes: scripts/teste-painel-ano-taxas-busca.js, teste-taxas-fora-da-conta.js e teste-dash-lucro-fontes.js.) */
const assert = require('assert');
const T = require('./_tela-empresa');
const scriptDe = (html) => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
const { despesasDaTela } = require('./_despesas-periodo');
const recorte = (js, ini, fim, oQue) => { const a = js.indexOf(ini), b = js.indexOf(fim, a + 1); assert.ok(a >= 0 && b > a, 'não achei ' + oQue + ' na tela'); return js.slice(a, b); };
const linha = (js, re, oQue) => { const m = re.exec(js); assert.ok(m, 'não achei ' + oQue + ' na tela'); return m[0]; };
/** o que um balão diz: [chave, alerta, título, [textos]] — null = o card não tem */
const lido = (h) => { const m = /<button type="button" class="blB( al)?" data-bl="(\w+)"[\s\S]*?<\/button><div class="blTxt" hidden data-tit="([^"]+)">([\s\S]*)$/.exec(h); return m && [m[2], !!m[1], m[3], m[4].split('<div class="blI">').slice(1).map((x) => x.replace(/(<\/div>)+$/, ''))]; };

for (const emp of ['girassol', 'good', 'ambtotal']) {
  const html = T.telaDaEmpresa(emp), js = scriptDe(html);
  const BASICO = [linha(js, /^const BRL = [^\n]+$/m, 'o BRL'), linha(js, /^const N = [^\n]+$/m, 'o N'), linha(js, /^const esc = [^\n]+$/m, 'o esc')].join('\n');
  const PECA = recorte(js, 'function balao(chave, alerta, titulo, textos){', '/* o render pede quando', 'o balão');
  const balao = new Function(PECA + '\nreturn balao;')(), BRL = new Function(BASICO + '\nreturn BRL;')(), N = new Function(BASICO + '\nreturn N;')(), esc = new Function(BASICO + '\nreturn esc;')();

  /* ═══ A. os avisos (os números do print do dono) ═══ */
  const fin = { linhas: 9200, por_linha: { real: 123, estimado: 111, ausente: 8966 }, completo: false, pedidos_nao_reais: 9017,
    por_canal: { mercadolivre: { estimado: 0, ausente: 7000 }, shopee: { estimado: 111, ausente: 1966 } }, ausentes_fora_do_total: 17, ausentes_no_total: 8949 };
  const HIST = { totais: { margens_sem_parcela: 17, financeiro: fin } };
  const avisosDaMargem = new Function(BASICO + '\n' + recorte(js, 'function avisosDaMargem(usaHist, hist){', '/* 28/12 — abrir, fechar', 'os avisos da margem') + '\nreturn avisosDaMargem;')();
  const itens = avisosDaMargem(true, HIST);
  assert.deepStrictEqual(itens, [
    '⚠ <b>17</b> vendas ficaram fora do lucro: ainda falta a comissão ou o frete. O faturamento já está contado.',
    '⏳ <b>111</b> itens vendidos têm a comissão ou o frete estimado. Acerta sozinho quando o marketplace fechar a conta.',
    '⚠ <b>8.949</b> itens vendidos estão no lucro sem confirmação da comissão ou do frete (venda gravada antes de o sistema guardar de onde veio o valor).',
    'Onde: Mercado Livre 7.000 · Shopee 2.077',
  ], emp + ': os avisos da margem mudaram de texto');
  assert.deepStrictEqual(avisosDaMargem(false, HIST), [], emp + ': no período curto (sem o histórico) esses avisos não existem');
  assert.deepStrictEqual(avisosDaMargem(true, null), []); assert.deepStrictEqual(avisosDaMargem(true, { totais: {} }), []);
  assert.deepStrictEqual(avisosDaMargem(true, { totais: { margens_sem_parcela: 0, financeiro: Object.assign({}, fin, { completo: true }) } }), [], emp + ': tudo real = sem aviso');
  assert.strictEqual(avisosDaMargem(true, { totais: { margens_sem_parcela: 3 } }).length, 1, emp + ': só a venda fora do total também avisa');
  assert.strictEqual(avisosDaMargem(true, { totais: { financeiro: fin } }).length, 4, emp + ': sem o total de fora no topo, ele vem da fonte');
  /* Codex #2128: a venda sem custo só aparece numa das duas contas — vale a maior */
  for (const [a, b] of [[1, 2], [2, 1]]) assert.ok(avisosDaMargem(true, { totais: { margens_sem_parcela: a, financeiro: { linhas: 9, completo: false, por_linha: { ausente: 2 }, por_canal: {}, ausentes_fora_do_total: b, ausentes_no_total: 0 } } })[0].startsWith('⚠ <b>2</b> vendas ficaram fora do lucro'), emp);
  { const so = (o) => avisosDaMargem(true, { totais: { financeiro: Object.assign({ linhas: 9, completo: false, por_canal: {} }, o) } });
    assert.deepStrictEqual(so({ por_linha: { estimado: 1 }, por_canal: { tiktok: { estimado: 1 }, ml: { estimado: 0, ausente: 0 } } }), ['⏳ <b>1</b> item vendido tem a comissão ou o frete estimado. Acerta sozinho quando o marketplace fechar a conta.', 'Onde: TikTok 1'], emp + ': um só, no singular, e o canal sem nada não aparece');
    assert.deepStrictEqual(so({ por_linha: { ausente: 5 }, ausentes_fora_do_total: 1, ausentes_no_total: 4 }).map((x) => x.slice(0, 39)), ['⚠ <b>1</b> venda ficou fora do lucro: a', '⚠ <b>4</b> itens vendidos estão no lucr']); assert.strictEqual(so({ por_linha: { ausente: 5 }, ausentes_fora_do_total: 2 })[1].slice(0, 9), '⚠ <b>3</b', 'servidor antigo: o resto é o que está dentro');
    /* o nome do canal vem do servidor: não vira HTML no balão */
    const xss = so({ por_linha: { estimado: 1 }, por_canal: { '<img src=x>': { estimado: 1, ausente: 0 } } }).join(''); assert.ok(xss.includes('Onde: &lt;img src=x&gt; 1') && !xss.includes('<img'), emp + ': o nome do canal entrou cru no balão'); }

  /* ═══ B. os cards, pelos trechos de produção ═══ */
  const recados = new Function('usaHist', 'HIST', 'N', recorte(js, '  const _tH = (usaHist && HIST.totais) || {};', "  $('kpis').innerHTML =", 'os recálculos') + '\nreturn { _recImp, _recMg };');
  {
    const card = recorte(js, "    (MC.temCfg\n      ? (function(){", "\n      : '<div class=\"kpi\" style=\"--kc:#64748b;cursor:pointer\"", 'o card do Lucro Bruto').replace("    (MC.temCfg\n      ? ", '');
    const DPm = despesasDaTela(js);   /* 15/12: as despesas do período de produção (lidas e zeradas, salvo o estado pedido) */
    const rodar = (av, refeitas, est) => { const DP = DPm(est), h = { totais: { margem: 1000, faturamento: 4000, margens_reconstruidas: refeitas } }; return new Function('usaHist', 'HIST', 'MC', 'fat', 'despesasDoPeriodo', 'avisoDespParcial', 'linhaParcial', 'BRL', '_avMg', '_recMg', 'balao',
      'return ' + card + ';')(true, h, {}, 0, DP.despesasDoPeriodo, DP.avisoDespParcial, DP.linhaParcial, BRL, av, recados(true, h, N)._recMg, balao); };
    const RECMG = '51 linha(s) tiveram a <b>margem recalculada</b> agora que o custo foi cadastrado. O Lucro Bruto pode ter subido por isso.';
    const com = rodar(itens, 51), visivel = (h) => h.split('<div class="blTxt" hidden')[0];
    assert.ok(com.includes('Lucro Bruto (M.C.)') && com.includes('<span class="nq">R$ 1.000,00</span> <span class="nq"') && com.includes('>· 25%</span>'), emp + ': o card do lucro mudou: ' + com);
    assert.deepStrictEqual(lido(com), ['lucro', true, 'Lucro Bruto', [...itens, RECMG]], emp + ': o balão do lucro não traz os avisos inteiros');
    assert.ok(!/fora do lucro|estimado|sem confirmação|recalculada|class="warn"/.test(visivel(com)), emp + ': o texto comprido voltou pra dentro do card: ' + com);
    assert.deepStrictEqual(lido(rodar([], 51)), ['lucro', false, 'Lucro Bruto', [RECMG]], emp + ': só a margem recalculada é detalhe, não alerta');
    const sem = rodar([], 0); assert.ok(lido(sem) === null && sem.endsWith('histórico completo</div></div>'), emp + ': sem o que dizer o card não tem balão: ' + sem.slice(-200));
    assert.deepStrictEqual(recados(false, null, N), { _recImp: '', _recMg: '' }, emp + ': no período curto não há recálculo do histórico');
  }
  {
    const card = recorte(js, "((function(){\n      // 31/07: no período LONGO o total de pedidos vem do histórico", "    })()) + (usaHist ?", 'o card dos Impostos') + '    })())';
    const rodar = (usaHist, tot, MC, pres) => new Function('usaHist', 'HIST', 'totPed', 'MC', 'N', 'esc', 'dBR', 'balao', '_recImp', '_pres', 'return ' + card + ';')(usaHist, { totais: tot }, 9, MC || {}, N, esc, (d) => d, balao, recados(usaHist, { totais: tot }, N)._recImp, pres || '');
    let b = lido(rodar(true, { pedidos_sem_imposto: 3, pedidos_sem_imposto_lista: [{ pedido: '125', data: '2026-11-02' }, { pedido: '<i>' }], impostos_recalculados: 320 }));
    assert.ok(b && b[0] === 'imposto' && b[1] && b[3].length === 2 && /3 pedido\(s\) sem alíquota<\/span> — entraram no histórico sem imposto calculado/.test(b[3][0]) && /125 <span[^>]*>\(2026-11-02\)<\/span> · &lt;i&gt;<\/b> <span[^>]*>\+1 outros/.test(b[3][0]) && b[3][1] === '320 imposto(s) recalculado(s) com a alíquota atual.', emp + ': o balão dos impostos: ' + JSON.stringify(b));
    assert.deepStrictEqual(lido(rodar(true, { impostos_recalculados: 320 })), ['imposto', false, 'Impostos', ['320 imposto(s) recalculado(s) com a alíquota atual.']]); assert.strictEqual(rodar(true, {}), ''); assert.strictEqual(rodar(false, null, { pedImp: 9 }), '');
    /* 01/01/2027: o Lucro Presumido no mesmo balão */
    assert.deepStrictEqual(lido(rodar(true, { impostos_recalculados: 1 }, null, 'PRES')), ['imposto', false, 'Impostos', ['PRES', '1 imposto(s) recalculado(s) com a alíquota atual.']]);
    b = lido(rodar(false, null, { pedImp: 7, impMotivo: ['x'] }, 'PRES')); assert.ok(b[1] && /2 pedido\(s\) sem alíquota<\/span>$/.test(b[3][0]) && b[3][1] === 'PRES', JSON.stringify(b));
    b = lido(rodar(false, null, { pedImp: 7, semAliqMeses: ['2026-12'] })); assert.ok(b[1] && /2 pedido\(s\) sem alíquota.*falta cadastrar o mês <b[^>]*>2026-12<\/b>/.test(b[3][0]), JSON.stringify(b));
  }
  {
    const card = recorte(js, "      (!(usaHist?HIST.totais.unidades:MC.unTot) ? 'sem itens no período'", ") +\n    // ── d195", 'o card do Custo');
    const avisoCom = new Function('esc', recorte(js, 'function avisoCom(', '\n}\n', 'o avisoCom') + '\n}\nreturn avisoCom;')(esc);
    const rodar = (usaHist, tot, MC) => new Function('usaHist', 'HIST', 'MC', 'N', 'avisoCom', 'balao', 'return ' + card + ';')(usaHist, { totais: tot }, MC || {}, N, avisoCom, balao);
    let h = rodar(true, { unidades: 1262, un_sem_custo: 38, skus_sem_custo: ['K5G', 'K10G'] }), b = lido(h); assert.ok(h.startsWith('1.262 unidades vendidas<button') && b[0] === 'custo' && b[1] && /38 un\. sem custo no período<\/span>.*K5G, K10G/.test(b[3][0]), emp + ': ' + h);
    assert.strictEqual(rodar(true, { unidades: 5 }), '5 unidades vendidas'); assert.strictEqual(rodar(false, null, { unTot: 0, cusUn: 0 }), 'sem itens no período'); assert.strictEqual(rodar(false, null, { unTot: 4, cusUn: 4 }), '4 unidades vendidas');
    h = rodar(false, null, { unTot: 9, cusUn: 7, semCustoSkus: ['A'] }); assert.ok(h.startsWith('9 unidades vendidas<button') && /sem custo em 2 de 9 un\./.test(lido(h)[3][0])); h = rodar(false, null, { unTot: 9, cusUn: 7, semDados: 2, semCustoSkus: ['A'] }); assert.ok(lido(h)[3].length === 1 && /2 pedido\(s\) fora da conta \(custo ainda não fechado\)/.test(lido(h)[3][0]));
  }

  /* ═══ C. o balão ═══ */
  {
    const ouve = {}, corpo = { filhos: [], classes: new Set(), appendChild(e) { this.filhos.push(e); }, classList: { add: (c) => corpo.classes.add(c), remove: (c) => corpo.classes.delete(c) } };
    const est = { bt: null, tela: 1000 };
    const botao = (html, x) => { const m = lido(html); return { className: 'blB' + (m[1] ? ' al' : ''), getAttribute: (k) => (k === 'data-bl' ? m[0] : null), nextElementSibling: { getAttribute: () => m[2], innerHTML: m[3].map((t) => '<div class="blI">' + t + '</div>').join('') }, getBoundingClientRect: () => ({ left: x, width: 26, bottom: 120 }) }; };
    const doc = { body: corpo, documentElement: { get clientWidth() { return est.tela; } }, querySelector: (s) => (est.bt && s === '.blB[data-bl="' + est.bt.getAttribute('data-bl') + '"]' ? est.bt : null), getElementById: (id) => corpo.filhos.find((e) => e.id === id) || null,
      createElement: () => ({ style: { p: {}, setProperty(k, v) { this.p[k] = v; } }, atr: {}, setAttribute(k, v) { this.atr[k] = v; }, offsetWidth: 300 }), addEventListener: (ev, f) => { ouve[ev] = f; } };
    const win = { scrollX: 0, scrollY: 40, addEventListener: (ev, f) => { ouve[ev] = f; } };
    const t = new Function('document', 'window', recorte(js, "let _blAberto = '';", '/* 15/12 (Codex A092/A093', 'abrir e fechar o balão') + '\nreturn { balaoClique, balaoFechar, balaoPintar, get aberto(){ return _blAberto; } };')(doc, win);
    const B1 = balao('lucro', true, 'Lucro Bruto', ['um', '', 'dois']), el = () => corpo.filhos[0], dentro = { closest: () => ({}) }, fora = { closest: () => null };
    assert.strictEqual(balao('x', true, 'T', ['', null]), '', 'sem texto, sem botão'); assert.ok(/ hidden /.test(B1) && /title="Lucro Bruto — clique pra ler" aria-label=/.test(B1));
    est.bt = botao(B1, 500); t.balaoPintar(); assert.strictEqual(corpo.filhos.length, 0, emp + ': o balão tem que nascer fechado (e o render não abre)');
    t.balaoClique(est.bt);
    assert.deepStrictEqual([t.aberto, el().style.display, el().className, el().style.left, el().style.top, el().style.p['--seta'], corpo.classes.has('temBalao')], ['lucro', 'block', 'balao al', '363px', '168px', '150px', true], emp + ': abre embaixo do botão, com a seta nele');
    assert.ok(el().innerHTML.includes('<div class="blTit">Lucro Bruto</div><div class="blI">um</div><div class="blI">dois</div>') && /class="blX" onclick="balaoFechar\(\)"/.test(el().innerHTML));
    t.balaoClique(est.bt); assert.deepStrictEqual([t.aberto, el().style.display, corpo.classes.has('temBalao')], ['', 'none', false], emp + ': o segundo clique fecha');
    /* não sai da tela: no card da ponta direita, no da esquerda, no celular */
    for (const [x, tela, left, seta] of [[960, 1000, '690px', '283px'], [4, 1000, '10px', '16px'], [300, 330, '20px', '284px']]) { est.tela = tela; est.bt = botao(B1, x); t.balaoClique(est.bt); assert.deepStrictEqual([el().style.left, el().style.p['--seta']], [left, seta], emp + ': x=' + x + ' numa tela de ' + tela); t.balaoFechar(); }
    /* clicar fora, Esc e a fileira que corre fecham; clicar nele, outra tecla e a página que rola, não */
    est.tela = 1000; est.bt = botao(B1, 500); const abre = () => { if (!t.aberto) t.balaoClique(est.bt); };
    for (const [nome, ev, fecha] of [['click', { target: fora }, 1], ['click', { target: dentro }, 0], ['keydown', { key: 'Escape' }, 1], ['keydown', { key: 'a' }, 0], ['scroll', { target: { id: 'kpis' } }, 1], ['scroll', { target: {} }, 0]]) { abre(); ouve[nome](ev); assert.strictEqual(t.aberto, fecha ? '' : 'lucro', emp + ': ' + nome + JSON.stringify(ev)); }
    /* os cards refeitos: o texto novo no balão aberto; o alerta que virou detalhe; o aviso que sumiu fecha */
    abre(); est.bt = botao(balao('lucro', false, 'Lucro Bruto', ['tres']), 600); t.balaoPintar(); assert.ok(/tres/.test(el().innerHTML) && !/dois/.test(el().innerHTML) && el().className === 'balao' && el().style.left === '463px'); est.bt = botao(balao('lucro', false, 'L', ['x']), 100); ouve.resize(); assert.strictEqual(el().style.left, '10px', 'a janela mudou: acompanha');
    est.bt = null; t.balaoPintar(); assert.deepStrictEqual([t.aberto, el().style.display], ['', 'none'], emp + ': trocou pra um período sem aviso e o balão ficou aberto com o texto do anterior'); assert.strictEqual(corpo.filhos.length, 1, 'um balão só');
  }

  /* ═══ D. a página ═══ */
  assert.ok(!/margemDet|mgDet|avMg\b[^=]*\{/.test(html) && js.includes(`'<div class="kpis" id="kpis"></div>'+\n`), emp + ': a faixa antiga embaixo dos cards saiu');
  assert.ok(/id="kMargem" style="display:none"><\/div>';\n  balaoPintar\(\);/.test(js), emp + ': o render tem que acompanhar o balão depois de refazer os cards');
  const altura = /\.hdr::after\{[^}]*height:(\d+)px/.exec(html), desce = /#avisoAliq:not\(:empty\),#avisoMagalu:not\(:empty\),#mktAviso:not\(:empty\),#histAviso:not\(:empty\)\{margin-top:(\d+)px!important\}/.exec(html);
  assert.ok(altura && desce && Number(desce[1]) >= Number(altura[1]), emp + ': o aviso logo abaixo do alto grudado tem que começar depois do esfumado dele ("fica meio cortado atrás")');
  assert.ok(/\.kpi \.blB\.al svg\{animation:blBalanca/.test(html) && /@media\(prefers-reduced-motion:reduce\)\{ \.kpi \.blB\.al svg\{animation:none\} \}/.test(html) && /body\.temBalao #navCards\{visibility:hidden\}/.test(html), emp + ': o alerta balança (e para pra quem pediu menos movimento), e os botões flutuantes não cobrem o balão');
}
console.log('ok — avisos dos cards de cima (as três empresas): o texto comprido fica no balãozinho do card, que abre no clique e acompanha o período; nenhum aviso some');
