'use strict';
/* 17/10 — venda do ML com PRAZO DE DISPONIBILIDADE (envio pending/manufacturing: "Aguardando disponibilidade de
   estoque"; a etiqueta só sai depois de "Já estou com o produto"). O dono vende assim de propósito, pra faturar no mês
   seguinte. O checkout tratava como "sem etiqueta" (problema do galpão). Prova, nas três empresas:
   (1) o ciclo de produção reconhece o envio pending/manufacturing na mesma consulta do Full, NÃO pede etiqueta, grava
       aguardando_disp no pedido e no manifesto, e o resumo do topo não conta como sem etiqueta;
   (2) a /lista de produção tira esses pedidos da fila de sem etiqueta e devolve à parte;
   (3) o painel mostra o aviso. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
for (const [emp, ciclo, painel] of [['AMB', 'amb-checkout-offline/ciclo.js', 'amb-checkout-offline/painel.html'], ['GOOD', 'good-checkout-offline/ciclo.js', 'good-checkout-offline/painel.html'], ['Girassol', 'girassol-backup-offline/ciclo.js', 'girassol-backup-offline/painel.html']]) {
  const src = require('./_fonte-ciclo').ler(raiz, ciclo);   /* 30/10: o ciclo como a empresa o roda (peça única) */
  assert.ok(/_stML = \(jS && jS\.status\) \|\| null; _subML = \(jS && jS\.substatus\) \|\| null;/.test(src), emp + ': o status do envio não é lido na consulta do Full');
  /* o ML usa o substatus manufacturing tanto em pending quanto em handling — a decisão não pode exigir 'pending' */
  const iD = src.indexOf("} else if (_stOk ? /manufacturing|buffered/i.test(String(_subML || '')) : _dispAntes) {");
  /* envio programado (buffered) também espera o ML; consulta que falhou mantém a marca anterior (Codex #706) */
  assert.ok(/const _dispAntes = \(\(\) => \{ try \{ const ps = JSON\.parse\(fs\.readFileSync\(path\.join\(dir, 'pedido\.json'\)[^\n]*ps\.aguardando_disp/.test(src) && /let _aguardaDispML = _dispAntes;/.test(src), emp + ': a marca da rodada anterior não é lida (ML fora devolveria o pedido à fila)');
  assert.ok(/_subML = \(jS && jS\.substatus\) \|\| null; _stOk = true;/.test(src), emp + ': não registra que a consulta respondeu');
  assert.ok(/\} else \{\n      if \(_stOk\) _aguardaDispML = false;/.test(src), emp + ': liberado no ML não volta ao normal');
  assert.ok(src.includes("if (/manufacturing|buffered/i.test(String(st.substatus || ''))) _aguardaDispML = true;"), emp + ': a consulta de reforço bem-sucedida não classifica o pedido como aguardando');
  assert.ok(!/_stML === 'pending' &&\/manufacturing\//.test(src), emp + ': ainda exige status pending (handling/manufacturing escaparia)');
  const iL = src.indexOf('https://api.mercadolibre.com/shipment_labels', src.indexOf('let _logiML'));
  assert.ok(iD > 0 && iL > iD, emp + ': o "aguardando disponibilidade" tem que ser decidido ANTES de pedir a etiqueta');
  assert.ok(/_aguardaDispML = true;/.test(src.slice(iD, iL)), emp + ': não marca o pedido');
  assert.ok(/aguardando_disp: !!_aguardaDispML && !\(temEtiqueta \|\| etiquetaMM\),/.test(src) && /aguardando_disp: !!snap\.aguardando_disp,/.test(src), emp + ': a marca não vai pro pedido/manifesto');
  assert.ok(/semEtiqueta: ids\.filter\(i => !man\[i\]\.tem_etiqueta && !man\[i\]\.full_ml && !man\[i\]\.aguardando_disp\)\.length/.test(src), emp + ': o resumo do topo ainda conta como sem etiqueta');
  const pn = require('./_fonte-painel').ler(raiz, painel);   /* 27/10: o painel servido (peça única) */
  assert.ok(/function _avisoDispML\(d\)/.test(pn) && /\+ _avisoFullML\(d\) \+ _avisoDispML\(d\);/.test(pn), emp + ': o painel não mostra o aviso');
}
let _fim = false;
process.on('beforeExit', () => { if (!_fim) { console.error('FALHOU: o teste terminou sem chegar ao fim'); process.exitCode = 1; } });
(async () => {
  process.env.ADMIN_KEY = 'chave-teste';
  require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: async () => { throw new Error('sem rede'); } };
  const painelDe = { AMB: 'amb-checkout-offline/painel.html', GOOD: 'good-checkout-offline/painel.html', Girassol: 'girassol-backup-offline/painel.html' };
  for (const [emp, arq, pref, envDir] of [['AMB', 'amb-checkout-offline/index.js', '/amb-checkout-offline', 'AMBBKP_CACHE_DIR'],
                                           ['GOOD', 'good-checkout-offline/index.js', '/good-checkout-offline', 'GOODBKP_CACHE_DIR'],
                                           ['Girassol', 'girassol-backup-offline/gbo-app.js', '/girassol-backup-offline', 'GIRABKP_CACHE_DIR']]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'disp-' + emp + '-')); process.env[envDir] = dir;
    const base = { cliente: 'X', nf_emissao: '2026-10-16', nf_id: 1, marketplace: 'ml', tem_etiqueta: false, numero_loja: '2000019000000001', visto_em: '2026-10-16T10:00:00.000Z' };
    fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({
      '777': Object.assign({ numero: 123800, nf_numero: '129500', etq_motivo: 'o ML ainda não liberou a etiqueta' }, base),
      '888': Object.assign({ numero: 123867, nf_numero: '129528', aguardando_disp: true, etq_motivo: 'aguardando disponibilidade de estoque no ML' }, base),
      '999': Object.assign({ numero: 123700, nf_numero: null, aguardando_disp: true }, base, { nf_id: null, nf_emissao: null }) }));
    const mod = require(path.join(raiz, arq));
    const h = mod.routes(async () => ({}));
    const u = new URL('http://x' + pref + '/lista?k=chave-teste');
    const res = { _s: 0, _b: '', writeHead(st) { this._s = st; }, setHeader() {}, end(b) { this._b = String(b || ''); } };
    await h({ method: 'GET', url: u.pathname + u.search, headers: {} }, res, u);
    const o = JSON.parse(res._b);
    assert.deepStrictEqual(o.sem_etiqueta_pedidos.map(x => String(x.numero)), ['123800'], emp + ': o pedido aguardando disponibilidade continua na fila de sem etiqueta');
    assert.strictEqual(o.sem_etiqueta, 1, emp + ': a contagem de sem etiqueta ainda inclui o aguardando disponibilidade');
    assert.deepStrictEqual((o.aguardando_disp_pedidos || []).map(x => String(x.numero)), ['123700', '123867'], emp + ': o aguardando disponibilidade não veio à parte pro aviso (do mais antigo pro mais novo)');
    /* 29/11: o aviso abre os CARDS — a lista traz os mesmos campos do card "sem etiqueta" */
    assert.deepStrictEqual(o.aguardando_disp_pedidos[1], { id: '888', numero: 123867, nf_numero: '129528', cliente: 'X', nf_emissao: '2026-10-16', marketplace: 'ml', numero_loja: '2000019000000001', visto_em: '2026-10-16T10:00:00.000Z', nf_id: 1 }, emp);
    assert.deepStrictEqual([o.aguardando_disp_pedidos[0].nf_numero, o.aguardando_disp_pedidos[0].nf_id], [null, null], emp);

    /* ── 29/11: A TELA — o aviso é clicável, vira chip, e mostra os cards (o código do painel servido) ── */
    const pn = require('./_fonte-painel').ler(raiz, painelDe[emp]);
    const fn = (nome) => { const m = new RegExp('\\nfunction ' + nome + '\\([^)]*\\)\\{[\\s\\S]*?\\n\\}').exec(pn); assert.ok(m, emp + ': não achei ' + nome); return m[0]; };
    const ramo = /\n  if\(filtroMkt==='aguardandoml'\)\{[\s\S]*?\n    return;\n  \}/.exec(pn); assert.ok(ramo, emp + ': o painel não tem a lista do aguardando o ML');
    const tela = (admin, lista) => { const box = { innerHTML: '' }; const obs = { abriu: [], toasts: [] };
      const api = new Function('box', 'souAdmin', 'abrirDanfe', 'toast', 'MKT', 'esc', 'linkBlingPedido', 'linkBlingNF', 'blocoHora', 'filtroMkt', 'aguardaMLCache',
        fn('_avisoDispML') + fn('abrirAguardandoML') + '\nfunction desenha(){' + ramo[0] + '\n box.innerHTML = "FILA"; }\nreturn { _avisoDispML, abrirAguardandoML, desenha };')(
        box, () => admin, (id) => obs.abriu.push(id), (m) => obs.toasts.push(m), { ml: { n: 'ML', c: '#ffe600' }, outro: { n: 'Outro', c: '#999' } },
        (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';'), (p) => (admin ? '[BLING ' + p.id + ']' : ''), (p) => (admin && p.nf_id ? '[NF ' + p.nf_id + ']' : ''), (p) => (p.nf_emissao ? '[HORA]' : ''), 'aguardandoml', lista);
      return { box, obs, api }; };
    let t = tela(true, o.aguardando_disp_pedidos);
    const aviso = t.api._avisoDispML(o);
    assert.ok(/onclick="setFiltroMkt\('aguardandoml'\)"/.test(aviso) && /⏳ 2 aguardando o ML liberar: 123700, 123867/.test(aviso), emp + ': o aviso não é clicável — ' + aviso.slice(0, 200));
    assert.strictEqual(t.api._avisoDispML({ aguardando_disp_pedidos: [] }), '');
    t.api.desenha();
    assert.strictEqual((t.box.innerHTML.match(/class="scard semetiq"/g) || []).length, 2, emp + ': um card por pedido');
    for (const pedaco of ['123867', 'NF 129528', '⏳ aguardando o ML', '[BLING 888]', '[NF 1]', '[HORA]', 'https://vendedores.mercadolivre.com.br/vendas/2000019000000001/detalhe', "onclick=\"abrirAguardandoML('888','123867',true)\"", "onclick=\"abrirAguardandoML('999','123700',false)\"", 'NF —'])
      assert.ok(t.box.innerHTML.includes(pedaco), emp + ': falta no card: ' + pedaco);
    /* estoquista: sem os links de admin */
    t = tela(false, o.aguardando_disp_pedidos); t.api.desenha(); assert.ok(!/BLING|mercadolivre\.com/.test(t.box.innerHTML) && /123867/.test(t.box.innerHTML), emp + ': estoquista vê o card sem os atalhos de admin');
    /* número da loja torto não vira link; cliente com HTML é escapado */
    t = tela(true, [{ id: '9', numero: 1, nf_numero: '2', cliente: '<b>x</b>', marketplace: 'ml', numero_loja: 'x"><script>' }]); t.api.desenha(); assert.ok(!/<script>|<b>x<\/b>|vendas\//.test(t.box.innerHTML), emp);
    /* lista vazia: recado, não tela em branco */
    t = tela(true, []); t.api.desenha(); assert.ok(/nenhum pedido aguardando o ML/.test(t.box.innerHTML));
    /* tocar no card: com NF abre a DANFE; sem NF só explica */
    t = tela(true, []); t.api.abrirAguardandoML('888', '123867', true); assert.deepStrictEqual([t.obs.abriu, t.obs.toasts.length], [['888'], 0]);
    t.api.abrirAguardandoML('999', '123700', false); assert.deepStrictEqual([t.obs.abriu.length, /123700/.test(t.obs.toasts[0])], [1, true]);
    /* o chip existe, e quando o ML libera todos a tela volta pra fila sozinha */
    assert.ok(pn.includes("if((aguardaMLCache||[]).length) html += chipBtn('⏳ Aguardando liberar', aguardaMLCache.length, 'aguardandoml');"), emp + ': sem o chip');   /* 15/12: ML e Shopee */
    assert.ok(pn.includes("aguardaMLCache = d.aguardando_disp_pedidos||[];\n    if(filtroMkt==='aguardandoml' && !aguardaMLCache.length) filtroMkt = null;"), emp + ': filtro preso numa lista vazia');
  }
  _fim = true;
  console.log('ok — venda do ML aguardando disponibilidade sai da fila de sem etiqueta e aparece num aviso, nas três empresas');
  process.exit(0);
})().catch(e => { console.error('FALHOU:', e.message); process.exit(1); });
