'use strict';
/* 19/12/2026 — DASHBOARD: OS CARDS NÃO ENTRAM MAIS EMBAIXO DO CABEÇALHO, O RESPIRO DOS BOTÕES E OS DOIS ATALHOS DO ALTO.
   O dono, com o print da AMB (os cards do alto cortados pelo cabeçalho grudado):
     "e pq no dashboard parece q as vezes os card superiores ficam pra dentro, como se tivesse rolado um pouco a página pra
      baixo? e mais, os botões de atualizar / checkout, eles precisam de uma leve separação, tão encostando embaixo. ao lado
      deles, faz 1 botão atalho rápido pra admin, Movimentação de Estoque (Gestão de Estoque (WMS)) E outro pra Devoluções."
   A tela é UMA (lib/checkout/painel/dashboard.html) e sai do gerador pras três empresas — tudo aqui roda na página GERADA
   de cada uma, com as funções de produção tiradas dela:
   1) a âncora (marcarAncora / restaurarAncora): com a página no TOPO não há âncora — os cards mudam de altura e a página
      não rola; rolada até uma seção, a seção continua no lugar (o que a âncora sempre fez); e marcar no topo apaga a
      âncora velha;
   2) a atualização de fundo (atualizarDados, de 3 em 3 min no Hoje) marca a âncora de AGORA antes de redesenhar — não
      reaplica a da última troca de período;
   3) os atalhos ao lado do Checkout: 🏭 Estoque (WMS) só na empresa com o galpão ligado na ficha (a AMB está sem), 📥
      Devoluções da PRÓPRIA empresa em outra aba — os endereços são os mesmos da barra do WMS e da barra de cima (nav.js);
      sem a capacidade, sem botão;
   4) o respiro: a linha dos atalhos "ir para" desce 8px no computador (no celular a regra de lá já dava). */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
const T = require('./_tela-empresa');
const E = require('../lib/checkout/painel/empresas');
const CE = require('../lib/checkout/config-empresa');
const { DEVOLUCOES } = require('../lib/checkout/painel/atalhos-galpao');
const { gerarPainel } = require('../lib/checkout/dashboard-modelo');

const scriptDe = (html) => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
const recorte = (js, ini, fim, oQue) => { const a = js.indexOf(ini), b = js.indexOf(fim, a + 1); assert.ok(a >= 0 && b > a, 'não achei ' + oQue + ' na tela'); return js.slice(a, b); };

(async () => {
  for (const emp of ['girassol', 'good', 'ambtotal']) {
    const html = T.telaDaEmpresa(emp);
    const js = scriptDe(html);

    /* ═══ 1) a âncora ═══ */
    {
      const ANC = recorte(js, 'let _ancEl=null, _ancTop=0;', '// ⚠️ aviso que DIZ QUAIS', 'a âncora');
      const mundo = (y) => {
        const rolagens = [];
        const win = { pageYOffset: y, scrollBy: (x, dy) => { rolagens.push(dy); win.pageYOffset += dy; } };
        /* três seções, como na tela: a 🔍 Buscar logo abaixo dos cards, a Análise, o TOP */
        const secs = [{ id: 'secBusca', topo: 470 - y, alt: 300 }, { id: 'secAnalise', topo: 800 - y, alt: 900 }, { id: 'secTop', topo: 1730 - y, alt: 700 }]
          .map((s) => Object.assign(s, { getBoundingClientRect() { return { top: s.topo, bottom: s.topo + s.alt }; } }));
        const doc = { documentElement: { get scrollTop() { return win.pageYOffset; } }, querySelectorAll: (q) => { assert.strictEqual(q, 'div.sec'); return secs; }, body: { contains: () => true } };
        const f = new Function('window', 'document', ANC + '\nreturn { marcarAncora, restaurarAncora, ancora: () => _ancEl };')(win, doc);
        /* os cards (acima de tudo) crescem `px`: toda seção desce junto */
        return Object.assign(f, { win, secs, rolagens, cresce: (px) => secs.forEach((s) => { s.topo += px; }) });
      };
      /* NO TOPO: sem âncora; os cards crescem e a página fica onde está */
      for (const y of [0, 1, 3.5]) {
        const m = mundo(y);
        m.marcarAncora(); m.cresce(40); m.restaurarAncora(); m.restaurarAncora();
        assert.deepStrictEqual([m.ancora(), m.rolagens], [null, []], emp + ': no topo (y=' + y + ') a página não pode rolar sozinha quando os cards mudam de altura');
      }
      /* ROLADA até uma seção: a seção mais perto do alto é a âncora, e ela continua no lugar (o que a âncora sempre fez) */
      { const m = mundo(760);   /* a Análise está a 40px do alto */
        m.marcarAncora();
        assert.strictEqual(m.ancora().id, 'secAnalise', emp + ': rolada, a âncora é a seção que está no alto da janela');
        m.cresce(55); m.restaurarAncora();
        assert.deepStrictEqual(m.rolagens, [55], emp + ': a página rola o que a seção desceu');
        m.secs.forEach((s) => { s.topo -= 55; });   /* a rolagem aconteceu: a seção voltou pro lugar */
        m.restaurarAncora(); m.cresce(1.5); m.restaurarAncora();
        assert.deepStrictEqual(m.rolagens, [55], emp + ': no lugar (ou a menos de 2px), não rola de novo'); }
      /* pouco rolada (4px ou mais) já não é o topo */
      { const m = mundo(4); m.marcarAncora(); assert.strictEqual(m.ancora().id, 'secBusca', emp + ': com 4px rolados a âncora volta a valer'); }
      /* marcar NO TOPO apaga a âncora velha (a de quando estava lá embaixo) */
      { const m = mundo(760); m.marcarAncora(); assert.ok(m.ancora());
        m.win.pageYOffset = 0; m.secs.forEach((s) => { s.topo += 760; });
        m.marcarAncora(); m.cresce(30); m.restaurarAncora();
        assert.deepStrictEqual([m.ancora(), m.rolagens], [null, []], emp + ': de volta ao topo, a âncora de antes não pode puxar a página'); }
    }

    /* ═══ 2) a atualização de fundo marca a âncora de AGORA antes de redesenhar ═══ */
    {
      const AT = recorte(js, 'async function atualizarDados(motivo){', 'let _recarregando = false;', 'a atualização de fundo');
      const ordem = [];
      const ctx = {
        periodo: 'dia', MOD: '/x', fetch: async () => ({ json: async () => ({ itens: [{ id: 1 }], vendas_bling: [] }) }),
        marcarAncora: () => ordem.push('marcar'), prepararVendas: () => ordem.push('preparar'), render: () => ordem.push('render'), renderAnalise: () => ordem.push('analise'), restaurarAncora: () => ordem.push('restaurar'),
        document: { getElementById: () => null },
      };
      const f = new Function(...Object.keys(ctx), 'let _recarregando = false, DADOS, VENDAS, HIST, _histFalhou, _histFresh, HLIN, _hlErro, _hlCarregando, _hlRefazer, _ultAtualiz;\n' + AT + '\nreturn atualizarDados;')(...Object.values(ctx));
      assert.strictEqual(await f('ciclo'), true);
      assert.deepStrictEqual(ordem, ['marcar', 'preparar', 'render', 'analise', 'restaurar'], emp + ': a atualização de fundo marca a âncora ANTES de redesenhar e só depois a reaplica');
      ordem.length = 0; assert.strictEqual(await f('custo'), true);
      assert.deepStrictEqual(ordem, ['marcar', 'preparar', 'render', 'analise', 'restaurar'], emp + ': idem depois de lançar um custo');
    }

    /* ═══ 3) os atalhos ao lado do Checkout ═══ */
    {
      const cap = JSON.parse(/^window\.__CAPAC = (\{[^\n]*\});$/m.exec(js)[1]);
      const MOD = /^const MOD = '([^']+)';$/m.exec(js)[1];
      const ficha = CE.configCheckout(emp);
      assert.strictEqual(MOD, '/' + ficha.modulo);
      /* as capacidades vêm dos PRODUTORES: a ficha (o galpão) e a lista das Devoluções da barra do WMS */
      assert.deepStrictEqual([cap.galpao, cap.devolucoes], [ficha.galpao === true, DEVOLUCOES[MOD] || null], emp + ': galpao/devolucoes do painel não batem com a ficha e a barra do WMS');
      assert.deepStrictEqual(E.atalhosDoAlto(emp, MOD), { galpao: cap.galpao, devolucoes: cap.devolucoes, dre: cap.dre, estoqueFoto: true, agentes: true }, emp + ': o que a tela recebeu é o que a peça diz');
      assert.deepStrictEqual(Object.keys(cap).sort(), ['agentes', 'canario', 'devolucoes', 'dre', 'estoqueFoto', 'freteMagalu', 'galpao', 'shopeeResumo', 'vendasSync'], emp + ': as capacidades de antes continuam todas lá');
      const ATALHOS = recorte(js, 'function atalhosDeFora(){', 'function montar(){', 'os atalhos do alto');
      const esc = new Function(/^const esc = [^\n]+$/m.exec(js)[0] + '\nreturn esc;')();
      const peca = (c, janela, rolou) => new Function('window', 'MOD', 'esc', 'irPra', ATALHOS + '\nreturn { atalhosDoTopo, atalhosDoTopoCel, irPraOuAbrir };')(Object.assign(janela || {}, { __CAPAC: c }), MOD, esc, (id) => (rolou || []).push(id));
      const atalhos = (c) => peca(c).atalhosDoTopo();
      const h = atalhos(cap);
      const wms = '<a class="btnAtalho" href="' + MOD + '/localizacao?aba=planta" title="Gestão de Estoque (WMS)">🏭 Estoque (WMS)</a>';
      assert.deepStrictEqual([cap.dre, atalhos({ dre: 'sim' })], [emp !== 'good', ''], emp + ': o DRE é da Girassol e da AMBTotal (23/12)');
      { const comChave = new Function('window', 'MOD', 'esc', 'irPra', 'ADMIN_K', ATALHOS + '\nreturn atalhosDoTopo();')({ __CAPAC: { dre: true } }, MOD, esc, null, 'a&b'); assert.ok(comChave.includes('href="' + MOD + '/dre?k=a%26b"'), 'aberto pela chave, o DRE abre com ela'); }
      const dre = '<a class="btnAtalho" href="' + MOD + '/dre" title="DRE desta empresa">📑 DRE</a>';
      const foto = '<a class="btnAtalho" href="' + MOD + '/estoque-foto" title="Foto do estoque de cada dia">📸 Estoque do dia</a><a class="btnAtalho" href="' + MOD + '/agentes" title="Agentes vendedores">🤖 Agentes</a>';   /* 24/12 e 25/12: as três */
      const dev = '<a class="btnAtalho" href="' + cap.devolucoes + '" target="_blank" rel="noopener" title="Devoluções desta empresa (abre em outra aba)">📥 Devoluções</a>';
      assert.strictEqual(h, (cap.dre ? dre : '') + foto + (cap.galpao ? wms : '') + dev, emp + ': os atalhos do alto');
      /* sem a capacidade, sem botão (a tela gerada sem o contrato; empresa sem galpão; empresa sem Devoluções) */
      assert.strictEqual(atalhos({}), '');
      assert.strictEqual(atalhos(undefined), '');
      assert.strictEqual(atalhos({ galpao: 'sim', devolucoes: '' }), '', 'só `galpao: true` liga o botão do WMS');
      assert.strictEqual(atalhos({ galpao: true }), wms);
      /* o endereço entra escapado no atributo */
      assert.ok(atalhos({ devolucoes: 'https://x/"><script>' }).includes('href="https://x/&quot;&gt;&lt;script&gt;"'));
      /* NO CELULAR os dois atalhos moram no fim do "↓ ir para uma seção…" também (com a página rolada, o alto grudado segue à mão) */
      const cel = peca(cap).atalhosDoTopoCel();
      assert.strictEqual(cel, (cap.dre ? '<option value="abrir:' + MOD + '/dre">abrir 📑 DRE</option>' : '') + '<option value="abrir:' + MOD + '/estoque-foto">abrir 📸 Estoque do dia</option><option value="abrir:' + MOD + '/agentes">abrir 🤖 Agentes</option>' + (cap.galpao ? '<option value="abrir:' + MOD + '/localizacao?aba=planta">abrir 🏭 Estoque (WMS)</option>' : '') + '<option value="abrir:' + cap.devolucoes + '">abrir 📥 Devoluções</option>', emp + ': os atalhos do celular');
      assert.strictEqual(peca({}).atalhosDoTopoCel(), '');
      assert.ok(js.includes("'<option value=\"secCfg\">⚙️ Impostos e Taxas</option>'+\n      atalhosDoTopoCel()+\n    '</select>'+"), emp + ': os atalhos não estão no fim do "ir para" do celular');
      assert.ok(js.includes('onchange="if(this.value){var v=this.value;this.selectedIndex=0;irPraOuAbrir(v)}"'), emp + ': o "ir para" do celular não trata o atalho de fora');
      /* 25/12, o dono: "Sempre mesmos links botoes desktop e celular" — a MESMA lista, na 1ª linha da página (fora do alto grudado) */
      assert.ok(/  \.atCel\{display:none\}\n  @media\(max-width:720px\)\{ \.hlinks \.btnAtalho\{display:none\} \.atCel\{display:flex;flex-wrap:wrap;/.test(html), emp + ': no celular os botões saem do alto grudado e aparecem na linha de baixo');
      assert.ok(js.includes("  '<div class=\"wrap\">'+\n      '<div class=\"atCel\">'+atalhosDoTopo()+'</div>'+\n"), emp + ': os botões do celular têm que ser os mesmos do computador, na 1ª linha da página');
      /* escolher uma seção rola até ela; escolher um atalho abre o endereço (na mesma aba); vazio não faz nada */
      { const janela = { location: { href: 'aqui' } }, rolou = [];
        const p3 = peca(cap, janela, rolou);
        p3.irPraOuAbrir(''); p3.irPraOuAbrir('secTop');
        assert.deepStrictEqual([rolou, janela.location.href], [['secTop'], 'aqui']);
        p3.irPraOuAbrir('abrir:' + cap.devolucoes);
        assert.deepStrictEqual([rolou, janela.location.href], [['secTop'], cap.devolucoes], emp + ': o atalho de fora abre o endereço, sem rolar'); }
      /* na tela: logo depois do Checkout, antes do selo "dados completos" */
      assert.ok(js.includes("'<a class=\"btnCheckout\" href=\"'+MOD+'/painel\">\\ud83e\\uddfe Checkout</a>'+\n        atalhosDoTopo()+\n        '<span id=\"coverTopo\"></span>'+"), emp + ': os atalhos não estão ao lado do Checkout');
    }

    /* ═══ 4) o respiro e o estilo ═══ */
    assert.ok(/@media\(min-width:721px\)\{ \.hbot\{margin-top:8px\} \}/.test(html), emp + ': sem o respiro entre os botões do alto e os atalhos "ir para"');
    assert.ok(/@media\(max-width:720px\)\{[\s\S]*?\.hbot\{margin-top:8px\}/.test(html), emp + ': o respiro do celular (a regra de sempre) sumiu');
    assert.ok(/\.btnAtalho\{display:inline-flex;[^}]*padding:5px 10px;[^}]*font-size:12px;white-space:nowrap\}/.test(html), emp + ': o atalho é botão pequeno, do tamanho do texto');
  }

  /* as três, lado a lado: o WMS nas duas com o galpão ligado, as Devoluções de cada uma — e os mesmos endereços da barra de cima */
  const caps = Object.fromEntries(['girassol', 'good', 'ambtotal'].map((e) => [e, E.atalhosDoAlto(e, '/' + CE.configCheckout(e).modulo)]));
  assert.throws(() => E.atalhosDoAlto('empresa-que-nao-existe', '/x'), /empresa desconhecida no contrato/, 'empresa fora do contrato não ganha atalho inventado');
  /* EMPRESA NOVA, só no contrato (o painel dela sai do registro — Codex A332): entra no galpão pela convenção da ficha, e
     fica sem o botão das Devoluções enquanto não tiver endereço na barra do WMS — a tela dela sai, com os atalhos certos */
  { const { carregar } = require('../lib/empresas/registro');
    const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'dash-atalhos-'));
    const contrato = JSON.parse(fs.readFileSync(path.join(raiz, 'contrato-empresas.json'), 'utf8'));
    contrato.empresas.aurora = { id_canonico: 'aurora', nome: 'Aurora Comercio', aliases: ['aurora'], slug_http: '/aurora', prefixo_env: 'AURORA_',
      prefixo_env_historico: { devolucoes: 'AURORA_', 'mover-pedidos': 'AURORA_' }, prefixo_fiscal: 'AURORA_', sufixo_tabelas: '_aurora', conta_marketplace: {}, dono_hoje: {}, dono_alvo: {}, capacidades: ['fiscal', 'checkout', 'ml'] };
    fs.writeFileSync(path.join(tmp, 'c.json'), JSON.stringify(contrato));
    const reg = carregar({ caminho: path.join(tmp, 'c.json'), servico: 'mover-pedidos' });
    assert.deepStrictEqual(E.atalhosDoAlto('aurora', '/aurora-checkout-offline', reg), { galpao: true, devolucoes: null, dre: true, estoqueFoto: true, agentes: true });
    const jsA = scriptDe(E.painelDaEmpresa('aurora', { registro: reg, defaultAliq: { '2026-01': 10 } }));
    const capA = JSON.parse(/^window\.__CAPAC = (\{[^\n]*\});$/m.exec(jsA)[1]);
    assert.deepStrictEqual([capA.galpao, capA.devolucoes], [true, null], 'a empresa nova: o WMS pela convenção, sem Devoluções');
    /* o registro de teste que só sabe `temCapacidade` (scripts/teste-painel-capacidades-contrato.js) não derruba a tela */
    assert.ok(/"galpao":true,"devolucoes":"https:/.test(E.painelDaEmpresa('good', { defaultAliq: {}, registro: { temCapacidade: () => null } }))); }
  /* o que o teste (ou um ajuste pontual) declarar por cima ganha, como nas outras capacidades */
  assert.ok(/"galpao":false,"devolucoes":null,"dre":true,"estoqueFoto":true,"agentes":true\};/.test(E.painelDaEmpresa('girassol', { defaultAliq: {}, capacidades: { galpao: false, devolucoes: null } })));
  assert.deepStrictEqual([caps.girassol.galpao, caps.good.galpao, caps.ambtotal.galpao], [true, true, false], 'o WMS: Girassol e GOOD; a AMB está com o galpão desligado na ficha');
  const H = 'https://good-devolucoes-x-marketplaces-x-nfsbling.onrender.com';
  assert.deepStrictEqual([caps.girassol.devolucoes, caps.good.devolucoes, caps.ambtotal.devolucoes], [H + '/girassol/', H + '/', H + '/amb/']);
  const nav = fs.readFileSync(path.join(raiz, 'public', 'comum', 'nav.js'), 'utf8');
  assert.ok(nav.includes("var DEV_HOST = '" + H + "';") && nav.includes("['↩️ Devoluções Girassol', DEV_HOST + '/girassol/']") && nav.includes("['↩️ Devoluções GOOD', DEV_HOST + '/']") && nav.includes("['↩️ Devoluções AMB', DEV_HOST + '/amb/']"), 'os endereços das Devoluções não são mais os da barra de cima (public/comum/nav.js)');
  for (const m of ['girassol-backup-offline', 'good-checkout-offline']) assert.ok(nav.includes("'/" + m + "/localizacao?aba=planta'"), 'o endereço do WMS não é mais o da barra de cima: ' + m);
  /* a tela gerada SEM o contrato (o gerador sozinho) não ganha botão nenhum */
  const semContrato = scriptDe(gerarPainel({ prefixo: '/amb-checkout-offline', identidadeDoModelo: true }));
  assert.ok(!/"galpao"|"devolucoes"/.test(/^window\.__CAPAC = (\{[^\n]*\});$/m.exec(semContrato)[1]));

  console.log('ok — dashboard: no topo a página não rola sozinha (os cards não entram embaixo do cabeçalho); rolada, a seção continua no lugar; a atualização de fundo usa a âncora de agora; e os atalhos 🏭 Estoque (WMS) e 📥 Devoluções saem ao lado do Checkout, por empresa, dos mesmos endereços das barras');
})().catch((e) => { console.error('FALHOU:', e && (e.stack || e.message)); process.exit(1); });
