'use strict';
/* 25/12/2026 — Toolbox 2.1.38: A MARGEM DE CONTRIBUIÇÃO DE VERDADE NA GRADE DA ESTEIRA.
   O dono: "lá mesmo [na esteira] mostrasse a MC em R$ e %" … "a gente tem tudo, é só rodar mm a esteira, atualizar a
   toolbox, e mandar bala na nossa calculadora". Exerce os arquivos de produção da extensão:
     A. bg-margem.js — o endereço da consulta e o pedido ao servidor (a chave vai no cabeçalho e não volta pra página);
     B. ct-esteira-margem.js — o canal de cada marketplace, o texto da célula, a fila e a célula;
     C. a cola: o manifesto carrega as peças na ordem, o fundo as importa, e o ct-esteira.js chama. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..', 'toolbox-extensao');
const BG = require('../toolbox-extensao/bg-margem.js');
const CT = require('../toolbox-extensao/ct-esteira-margem.js');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

(async () => {
  /* ═══ A — o fundo ═══ */
  const H = 'https://mover-pedidos-aguardando-x-atendido.onrender.com';
  assert.strictEqual(BG.tbMargemUrl(H, 'girassol-backup-offline', '50-furo g800', { ml: 100, shopee: '89.9', tiktok: '', magalu: null }), H + '/girassol-backup-offline/margem-do-produto?sku=50-furo%20g800&ml=100&shopee=89.9', 'o endereço: o SKU escapado e só os canais com preço');
  assert.strictEqual(BG.tbMargemUrl(H + '/', 'amb-checkout-offline', 'A', { tiktok: 10.005, magalu: 5, amazon: 7 }), H + '/amb-checkout-offline/margem-do-produto?sku=A&tiktok=10.01&magalu=5&magalu50=1&amazon=7');
  for (const [b, c, s, p, oQue] of [[H, 'x', '', { ml: 1 }, 'sem SKU'], [H, 'abc', 'A', {}, 'sem preço'], [H, 'abc', 'A', { ml: 'abc' }, 'preço que não é número'], [H, 'abc', 'A', { ml: -1 }, 'preço negativo'], [H, 'abc', 'A', { ml: 0 }, 'preço zero'],
    [H, '../x', 'A', { ml: 1 }, 'pasta torta'], ['http://inseguro.com', 'abc', 'A', { ml: 1 }, 'servidor sem https'], [H + '/x?k=1', 'abc', 'A', { ml: 1 }, 'servidor com caminho'], [H, 'abc', 'A'.repeat(81), { ml: 1 }, 'SKU gigante'], [H, 'abc', 'A', { ml: 1e6 }, 'preço absurdo'], [H, 'abc', 'A', { xyz: 10 }, 'canal desconhecido']]) {
    assert.strictEqual(BG.tbMargemUrl(b, c, s, p), null, oQue + ': sem endereço');
  }
  const DADOS = { ok: true, sku: 'A', canais: { shopee: { ok: true, mc: 28, mc_pct: 28 } } };
  const amb = (cfg, resp) => { const visto = {}; return { visto, ler: async (chaves) => { visto.chaves = chaves; return cfg; }, ficha: (e) => ({ girassol: { checkout: 'girassol-backup-offline' }, amb: { checkout: 'amb-checkout-offline' } })[e] || null,
    fetch: async (u, o) => { visto.url = u; visto.cab = o.headers; visto.metodo = o.method; if (resp instanceof Error) throw resp; return resp; } }; };
  const ok200 = { ok: true, status: 200, json: async () => DADOS };
  { const a = amb({ tb_empresa: 'girassol', sceKey: ' CHAVE-DA-CENTRAL ' }, ok200);
    const r = await BG.tbMargemPedir({ tipo: 'TB_MARGEM_PRODUTO', sku: 'A', precos: { shopee: 100 } }, a);
    assert.deepStrictEqual([r, a.visto.url, a.visto.cab, a.visto.metodo], [{ ok: true, dados: DADOS }, H + '/girassol-backup-offline/margem-do-produto?sku=A&shopee=100', { 'X-Admin-Key': 'CHAVE-DA-CENTRAL' }, 'GET'],
      'a chave da Central vai no CABEÇALHO (nunca na URL), só leitura');
    assert.ok(!JSON.stringify(r).includes('CHAVE-DA-CENTRAL') && !a.visto.url.includes('CHAVE'), 'a chave não volta pra página nem aparece no endereço'); }
  { const a = amb({ tb_empresa: 'amb', chave: 'ANTIGA', tb_servidor: 'https://outro.onrender.com' }, ok200);
    await BG.tbMargemPedir({ sku: 'A', precos: { ml: 50 } }, a);
    assert.deepStrictEqual([a.visto.url, a.visto.cab['X-Admin-Key']], ['https://outro.onrender.com/amb-checkout-offline/margem-do-produto?sku=A&ml=50', 'ANTIGA'], 'a empresa e o servidor da instalação; a chave que o painel antigo guardou também vale'); }
  for (const [cfg, resp, msg, re, oQue] of [
    [{ sceKey: 'K' }, ok200, { sku: 'A', precos: { ml: 1 } }, /escolha a empresa/, 'sem empresa'],
    [{ tb_empresa: 'girassol' }, ok200, { sku: 'A', precos: { ml: 1 } }, /falta a ADMIN_KEY/, 'sem chave'],
    [{ tb_empresa: 'girassol', sceKey: '   ' }, ok200, { sku: 'A', precos: { ml: 1 } }, /falta a ADMIN_KEY/, 'chave só de espaços'],
    [{ tb_empresa: 'desconhecida', sceKey: 'K' }, ok200, { sku: 'A', precos: { ml: 1 } }, /SKU ou preço inválido/, 'empresa sem ficha'],
    [{ tb_empresa: 'girassol', sceKey: 'K' }, ok200, { sku: '', precos: { ml: 1 } }, /SKU ou preço inválido/, 'sem SKU'],
    [{ tb_empresa: 'girassol', sceKey: 'K' }, new Error('rede'), { sku: 'A', precos: { ml: 1 } }, /não respondeu/, 'a rede caiu'],
    [{ tb_empresa: 'girassol', sceKey: 'K' }, { ok: false, status: 404, json: async () => ({ error: 'not found' }) }, { sku: 'A', precos: { ml: 1 } }, /ADMIN_KEY da Central não foi aceita/, '404 (chave errada)'],
    [{ tb_empresa: 'girassol', sceKey: 'K' }, { ok: false, status: 503, json: async () => null }, { sku: 'A', precos: { ml: 1 } }, /respondeu 503/, '503'],
    [{ tb_empresa: 'girassol', sceKey: 'K' }, { ok: true, status: 200, json: async () => { throw new Error('x'); } }, { sku: 'A', precos: { ml: 1 } }, /sem os dados/, 'corpo que não é JSON'],
    [{ tb_empresa: 'girassol', sceKey: 'K' }, { ok: true, status: 200, json: async () => ({ ok: false, erro: 'a conta não fechou' }) }, { sku: 'A', precos: { ml: 1 } }, /a conta não fechou/, 'o servidor disse que não']]) {
    const r = await BG.tbMargemPedir(msg, amb(cfg, resp));
    assert.ok(r.ok === false && re.test(r.motivo) && r.dados === undefined, oQue + ': ' + JSON.stringify(r));
  }

  /* ═══ B — a tela ═══ */
  for (const [nome, canal] of [['Mercado Livre', 'ml'], ['MERCADO LIVRE FULL', 'ml'], ['MercadoLivre Girassol', 'ml'], ['ML', 'ml'], ['Loja ML 2', 'ml'], ['Shopee', 'shopee'], ['shopee amb', 'shopee'], ['TikTok Shop', 'tiktok'], ['Tik Tok', 'tiktok'],
    ['Magalu', 'magalu'], ['Magazine Luiza', 'magalu'], ['Amazon', 'amazon'], ['AMAZON AMB', 'amazon'], ['Amazon Full', null], ['Amazon FBA', null], ['SHEIN', null], ['Madeira Madeira', null], ['Olist', null], ['HTML', null], ['Família', null], ['', null], [null, null]]) {
    assert.strictEqual(CT.esteiraCanalDoMarketplace(nome), canal, 'o canal de "' + nome + '"');
  }
  const CONTA = (mc, pct) => ({ ok: true, preco: 100, mc, mc_pct: pct, componentes: { custo: 30, tarifa: 11.5, frete: 16.85, imposto: 8 }, nao_inclui: ['Ads', 'afiliado'], avisos: [] });
  const RESP = { ok: true, dados: { custo: { valor: 30, fonte: 'o custo do dashboard, hoje' }, aliquota: { valor: 8, aviso: 'a alíquota de 2026-12 não foi lançada: usei a de 2026-11' }, canais: {
    ml: { ok: true, tipo_do_anuncio: 'gold_pro', anuncio_de_referencia: 'MLB1', classico: CONTA(33.65, 33.65), premium: CONTA(28.65, 28.65), avisos: ['aviso do ML'] },
    shopee: Object.assign(CONTA(28, 28), { partes: [] }), tiktok: CONTA(-3.5, -3.5), magalu: { ok: false, falta: ['a tabela de coparticipação'] } } } };
  const ml = CT.esteiraTextoDaMargem('ml', RESP);
  assert.deepStrictEqual([ml.texto, ml.classe], ['P R$ 28,65 · 28,7%', 'mc-ok'], 'no ML a célula mostra a MC do TIPO do anúncio (Premium), em R$ e %');
  for (const trecho of ['Clássico: R$ 33,65 (33,7%) = preço R$ 100,00 − custo R$ 30,00 − tarifa R$ 11,50 − frete R$ 16,85 − imposto R$ 8,00', 'Premium: R$ 28,65 (28,7%)', 'anúncio: MLB1 (Premium)', 'aviso do ML', 'usei a de 2026-11', 'custo: o custo do dashboard, hoje', 'não inclui: Ads; afiliado']) assert.ok(ml.titulo.includes(trecho), 'passando o mouse, a conta inteira: falta "' + trecho + '" em ' + ml.titulo);
  /* 2.1.45 — o dono: "MC MKTP e MC quando FLEX … uma linha embaixo": o lucro com o nosso motoboy, com a cor DELE, e a conta no mouse */
  { const fx = (o) => Object.assign({ ok: true, mc: [24.51], mc_pct: [24.51], tarifa: 34.49, frete: [1], imposto: [10], motoboy: 9, explica: 'motoboy R$ 9,00 − R$ 8,00 que a Shopee devolve' }, o);
    const t = (c, f, tipo) => CT.esteiraTextoDaMargem(c, { ok: true, dados: { canais: { [c]: c === 'ml' ? { ok: true, classico: Object.assign(CONTA(10.55, 30.2), { flex: f }), premium: CONTA(1, 1) } : Object.assign(CONTA(25.51, 25.51), { flex: f }) } } }, tipo);
    const sh = t('shopee', fx()); assert.deepStrictEqual([sh.texto, sh.flex.texto, sh.flex.classe], ['R$ 25,51 · 25,5%', 'R$ 24,51 · 24,5%', 'mc-ok']); assert.ok(sh.titulo.includes('No FLEX (nosso motoboy entrega): R$ 24,51 (24,5%) · tarifa R$ 34,49 · motoboy R$ 9,00 − R$ 8,00 que a Shopee devolve'), sh.titulo);
    const m = t('ml', fx({ mc: [-0.7, 2.9], mc_pct: [-2.93, 12.13] }), 'gold_special'); assert.deepStrictEqual([m.texto, m.flex.texto, m.flex.classe], ['R$ 10,55 · 30,2%', '−R$ 0,70 a 2,90', 'mc-neg'], 'depende da distância: os dois números, e a cor é a do pior'); assert.match(m.titulo, /\(-2,9% a 12,1%\)/); assert.strictEqual(t('ml', fx(), 'gold_pro').flex, null, 'o tipo sem o Flex não herda o do outro');
    assert.deepStrictEqual([t('magalu', fx({ aproximado: 'poucas vendas' })).flex.texto, t('magalu', fx({ ok: false, falta: ['o motoboy'] })).flex.texto, t('tiktok', undefined).flex], ['≈R$ 24,51 · 24,5%', '?', null]); assert.ok(/≈ poucas vendas/.test(t('magalu', fx({ aproximado: 'poucas vendas' })).titulo));
    /* (Codex #1940) o anúncio só do Flex não tem a conta do marketplace, e tem a dele: a célula mostra; faltando nos dois, a falta aparece uma vez */
    { const so = (f) => CT.esteiraTextoDaMargem('ml', { ok: true, dados: { canais: { ml: { ok: false, classico: { ok: false, falta: ['frete (flex_fica_pra_depois)'], flex: f }, premium: { ok: false, falta: ['x'] } } } } }, 'gold_special'), a = so(fx({ mc: [37.3], mc_pct: [37.3] }));
      assert.deepStrictEqual([/^MC \?/.test(a.texto), a.classe, a.flex.texto, a.flex.classe, /falta: frete[\s\S]*No FLEX \(nosso motoboy entrega\): R\$ 37,30/.test(a.titulo), so({ ok: false, falta: ['custo'] }).flex], [true, 'mc-falta', 'R$ 37,30 · 37,3%', 'mc-ok', true, null]);
      const g = CT.esteiraTextoDaMargem('magalu', { ok: true, dados: { canais: { magalu: { ok: false, falta: ['o peso'], flex: fx() } } } }); assert.deepStrictEqual([g.texto, g.flex.texto, /No FLEX/.test(g.titulo)], ['MC ? sem peso', 'R$ 24,51 · 24,5%', true]);
      const pv = CT.esteiraTextoDaMargem('ml', { ok: true, dados: { canais: { ml: { ok: true, categoria_prevista: { nome: 'Lixas' }, classico: Object.assign(CONTA(1, 1), { flex: fx() }), premium: CONTA(1, 1) } } } }, 'gold_special'); assert.strictEqual(pv.flex.texto, '≈R$ 24,51 · 24,5%', 'a categoria prevista é dúvida pra tarifa do Flex também'); }
    /* a célula: MKTP em cima, FLEX embaixo; sem Flex, só o número */
    const doc = { createElement: () => no() }, no = () => { const f = []; const o = { f, title: '', className: '', ownerDocument: doc, get firstChild() { return f[0] || null; }, get textContent() { return f.map((x) => (typeof x === 'string' ? x : x.textContent)).join(''); }, set textContent(v) { f.length = 0; if (v) f.push(String(v)); }, insertBefore(x, ref) { f.splice(ref == null ? f.length : f.indexOf(ref), 0, x); }, appendChild(x) { f.push(x); } }; return o; };
    const el = no(); CT.esteiraEscreverMargem(el, sh, 'g-marg g-mc'); assert.deepStrictEqual([el.textContent, el.className, el.f.length, el.f[0].className, el.f[2].className, el.f[2].f[0].textContent, el.title], ['MKTPR$ 25,51 · 25,5%FLEXR$ 24,51 · 24,5%', 'g-marg g-mc mc-ok', 3, 'g-mc-r', 'g-mc-flex mc-ok', 'FLEX', sh.titulo]);
    CT.esteiraEscreverMargem(el, { texto: 'MC …', titulo: '', classe: 'mc-falta' }, 'x'); assert.deepStrictEqual([el.textContent, el.f.length, el.className], ['MC …', 1, 'x mc-falta'], 'a linha do Flex não sobra da conta anterior');
    assert.ok(/MKTP<\/b>: o marketplace entrega/.test(CT.ESTEIRA_MARGEM_LEGENDA) && /FLEX<\/b>: o nosso motoboy entrega/.test(CT.ESTEIRA_MARGEM_LEGENDA) && !/campanha e motoboy/.test(CT.ESTEIRA_MARGEM_LEGENDA)); }
  const mlC = CT.esteiraTextoDaMargem('ml', { ok: true, dados: { canais: { ml: { ok: true, tipo_do_anuncio: 'gold_special', classico: CONTA(33.65, 33.65), premium: CONTA(28.65, 28.65) } } } });
  assert.strictEqual(mlC.texto, 'C R$ 33,65 · 33,7%', 'anúncio Clássico: a MC do Clássico');
  assert.strictEqual(CT.esteiraTextoDaMargem('shopee', { ok: true, dados: { canais: { shopee: CONTA(1128.6, 28.22) } } }).texto, 'R$ 1.128,60 · 28,2%', 'milhar com ponto, centavos com vírgula');
  assert.deepStrictEqual([CT.esteiraTextoDaMargem('shopee', RESP).texto, CT.esteiraTextoDaMargem('shopee', RESP).classe], ['R$ 28,00 · 28%', 'mc-ok']);
  assert.deepStrictEqual([CT.esteiraTextoDaMargem('tiktok', RESP).texto, CT.esteiraTextoDaMargem('tiktok', RESP).classe], ['−R$ 3,50 · -3,5%', 'mc-neg'], 'MC negativa: vermelho');
  assert.strictEqual(CT.esteiraTextoDaMargem('shopee', { ok: true, dados: { canais: { shopee: CONTA(9.99, 9.99) } } }).classe, 'mc-fina', 'até 10%: amarelo');
  assert.strictEqual(CT.esteiraTextoDaMargem('shopee', { ok: true, dados: { canais: { shopee: CONTA(10, 10) } } }).classe, 'mc-ok', '10% em diante: verde');
  assert.strictEqual(CT.esteiraTextoDaMargem('shopee', { ok: true, dados: { canais: { shopee: CONTA(0, 0) } } }).classe, 'mc-fina', 'zero não é negativa');
  /* o que falta NUNCA vira número */
  const faltas = [['magalu', RESP, /falta a tabela de coparticipação/], ['shopee', { ok: false, motivo: 'falta a ADMIN_KEY na Central da Toolbox' }, /falta a ADMIN_KEY/], ['shopee', null, /sem resposta/], ['shopee', { ok: true, dados: { canais: {} } }, /não devolveu este canal/],
    ['ml', { ok: true, dados: { canais: { ml: { ok: false, falta: ['nenhum anúncio do Mercado Livre com este SKU'] } } } }, /nenhum anúncio do Mercado Livre/],
    ['ml', { ok: true, dados: { canais: { ml: { ok: true, tipo_do_anuncio: 'gold_pro', classico: CONTA(33.65, 33.65), premium: { ok: false, falta: ['frete (sem_o_peso_da_embalagem)'] } } } } }, /sem_o_peso_da_embalagem/]];
  for (const [canal, resp, re] of faltas) { const t = CT.esteiraTextoDaMargem(canal, resp); assert.ok(/^MC \?( [a-zC ]+)?$/.test(t.texto) && t.classe === 'mc-falta' && re.test(t.titulo) && !/R\$ \d/.test(t.texto), canal + ': ' + JSON.stringify(t)); }

  /* 2.1.40: o porquê, curto, na própria célula (o print do dono: "MC ?" mudo na Shopee e no TikTok) */
  for (const [falta, texto] of [['custo', 'MC ? sem custo'], ['alíquota de 2026-12', 'MC ? sem imposto'], ['frete (sem_o_peso_da_embalagem)', 'MC ? sem peso'], ['a tabela de coparticipação de frete do Magalu por peso', 'MC ? sem tabela'], ['nenhum anúncio do Mercado Livre com este SKU', 'MC ? sem categoria'], ['outra coisa', 'MC ?']])
    assert.strictEqual(CT.esteiraTextoDaMargem('shopee', { ok: true, dados: { canais: { shopee: { ok: false, falta: [falta] } } } }).texto, texto);
  assert.deepStrictEqual([CT.esteiraTextoDaMargem('shopee', { ok: false, motivo: 'falta a ADMIN_KEY na Central da Toolbox' }).texto, CT.esteiraTextoDaMargem('shopee', { ok: false, motivo: 'o servidor não respondeu' }).texto], ['MC ? ver Central', 'MC ? sem resposta']);
  /* a coluna do ML pede cada tipo; o título segue dizendo qual é o do anúncio */
  { const r = { ok: true, dados: { canais: { ml: { ok: true, tipo_do_anuncio: 'gold_pro', anuncio_de_referencia: 'MLB1', classico: CONTA(33.65, 33.65), premium: CONTA(28.65, 28.65) } } } };
    assert.deepStrictEqual([CT.esteiraTextoDaMargem('ml', r, 'gold_special').texto, CT.esteiraTextoDaMargem('ml', r, 'gold_pro').texto, CT.esteiraTextoDaMargem('ml', r).texto], ['R$ 33,65 · 33,7%', 'R$ 28,65 · 28,7%', 'P R$ 28,65 · 28,7%']);
    assert.ok(/anúncio: MLB1 \(Premium\)/.test(CT.esteiraTextoDaMargem('ml', r, 'gold_special').titulo)); }
  /* a categoria do ML pela tela Categorias de produtos → carrinho → MLIVRE → "ID na loja" */
  /* o fundo leva o que a grade leu no cadastro — só o que é válido */
  assert.strictEqual(BG.tbMargemUrl(H, 'girassol-backup-offline', 'A', { ml: 100 }, 'MLB1', { custo: 8.156, peso_g: 800.4, nome: ' Disco  5&6 ' }), H + '/girassol-backup-offline/margem-do-produto?sku=A&ml=100&categoria_ml=MLB1&custo=8.16&peso_g=800&nome=Disco%205%266');
  for (const ruim of [null, 'x', {}, { custo: 0, peso_g: -1, nome: '  ' }, { custo: 'abc', peso_g: null, nome: 5 }, { custo: 1e7, peso_g: 1e7 }]) assert.strictEqual(BG.tbMargemUrl(H, 'girassol-backup-offline', 'A', { ml: 100 }, '', ruim), H + '/girassol-backup-offline/margem-do-produto?sku=A&ml=100', JSON.stringify(ruim));

  /* a fila: uma consulta por (SKU, canal, preço), no máximo 2 ao mesmo tempo, e só o que deu certo fica guardado */
  { const pedidos = []; const soltar = [];
    const mandar = (msg) => { pedidos.push(msg); return new Promise((ok) => soltar.push(ok)); };
    let t = 0; const fila = CT.criarEsteiraMargem(mandar, { agora: () => t });
    const got = [];
    assert.strictEqual(fila.pedir('A', 'ml', 100, (r) => got.push(['a1', r.ok])), true);
    fila.pedir('A', 'ml', 100.001, (r) => got.push(['a2', r.ok]));   /* o mesmo preço (ao centavo): pega carona */
    fila.pedir('B', 'shopee', 50, (r) => got.push(['b', r.ok]));
    fila.pedir('C', 'tiktok', 20, (r) => got.push(['c', r.ok]));
    assert.deepStrictEqual([pedidos.length, pedidos[0], fila.pendentes()], [2, { tipo: 'TB_MARGEM_PRODUTO', sku: 'A', precos: { ml: 100 } }, 3], 'duas ao mesmo tempo; a repetida não pede de novo');
    soltar[0]({ ok: true, dados: {} }); await Promise.resolve(); await Promise.resolve();
    assert.deepStrictEqual([got, pedidos.length], [[['a1', true], ['a2', true]], 3], 'as duas células do mesmo pedido recebem; a 3ª consulta sai');
    soltar[1]({ ok: false, motivo: 'o servidor não respondeu' }); soltar[2](null); await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    assert.deepStrictEqual(got.slice(2), [['b', false], ['c', false]], 'falha e fundo mudo viram "não deu"');
    const antes = pedidos.length;
    fila.pedir('A', 'ml', 100, (r) => got.push(['a3', r.ok]));
    assert.deepStrictEqual([pedidos.length, got[got.length - 1]], [antes, ['a3', true]], 'o que deu certo está guardado: responde na hora, sem pedir');
    fila.pedir('B', 'shopee', 50, () => {});
    assert.strictEqual(pedidos.length, antes + 1, 'o que FALHOU não fica guardado: pede de novo');
    t = 10 * 60 * 1000 + 1; fila.pedir('A', 'ml', 100, () => {});
    assert.strictEqual(pedidos.length, antes + 2, 'passados 10 minutos, o guardado vence');
    fila.pedir('A', 'ml', 101, () => {});
    assert.strictEqual(pedidos.filter((p) => p.precos.ml === 101).length + fila.pendentes() > 0, true, 'outro preço é outra consulta');
    assert.deepStrictEqual([fila.pedir('', 'ml', 100, () => {}), fila.pedir('A', null, 100, () => {}), fila.pedir('A', 'ml', 0, () => {}), fila.pedir('A', 'ml', 'x', () => {})], [false, false, false, false], 'sem SKU, sem canal ou sem preço: nada a pedir');
    /* 2.1.46: a categoria do ML vai na conta do ML e na da Amazon (a comissão dela sai dela); nas outras, não */
    { const msgs = [], f = CT.criarEsteiraMargem((m) => { msgs.push(m); return new Promise(() => {}); }, { simultaneas: 9 }); for (const c of ['ml', 'amazon', 'shopee', 'magalu']) f.pedir('A', c, 10, () => {}, 'MLB5'); assert.deepStrictEqual(msgs.map((m) => m.categoria_ml), ['MLB5', 'MLB5', undefined, undefined]); }
    const fq = CT.criarEsteiraMargem(() => { throw new Error('extensão recarregada'); }); let rq = 'nada';
    fq.pedir('A', 'ml', 1, (r) => { rq = r; }); assert.deepStrictEqual([rq.ok, /recarregue a página/.test(rq.motivo)], [false, true], 'o fundo que LANÇA não trava a fila'); }

  /* a célula: mostra "calculando", depois a MC; o pedido mais novo vence; canal desconhecido não mexe */
  { const el = () => { const a = { 'data-mc-vez': null }; return { textContent: '+70%', title: '', className: 'g-marg', getAttribute: (k) => a[k], setAttribute: (k, v) => { a[k] = String(v); } }; };
    const esperando = []; const fila = { pedir: (sku, canal, preco, pronto) => { esperando.push({ sku, canal, preco, pronto }); return true; } };
    const e1 = el();
    assert.strictEqual(CT.esteiraMargemNaCelula(fila, e1, 'A', 'Shopee', 100), true);
    assert.deepStrictEqual([e1.textContent, e1.className, esperando[0].canal, esperando[0].preco], ['MC …', 'g-marg g-mc mc-falta', 'shopee', 100], 'enquanto não chega: "MC …" (não a conta antiga)');
    CT.esteiraMargemNaCelula(fila, e1, 'A', 'Shopee', 90);            /* a pessoa mudou o preço */
    esperando[0].pronto(RESP);                                        /* a resposta do preço VELHO chega depois */
    assert.strictEqual(e1.textContent, 'MC …', 'a resposta do preço anterior é ignorada');
    esperando[1].pronto(RESP);
    assert.deepStrictEqual([e1.textContent, e1.className, /Margem de contribuição \(1 unidade\): R\$ 28,00/.test(e1.title)], ['R$ 28,00 · 28%', 'g-marg g-mc mc-ok', true]);
    const e2 = el();
    assert.deepStrictEqual([CT.esteiraMargemNaCelula(fila, e2, 'A', 'SHEIN', 100), e2.textContent, e2.className, esperando.length], [false, '+70%', 'g-marg', 2], 'marketplace que a calculadora não conhece: a célula fica como estava e nada é pedido');
    const e3 = el();
    CT.esteiraMargemNaCelula(fila, e3, 'A', 'Shopee', null);
    assert.deepStrictEqual([e3.textContent, esperando.length], ['', 2], 'sem preço: célula vazia, nada pedido');
    assert.strictEqual(CT.esteiraMargemNaCelula(fila, null, 'A', 'Shopee', 1), false); }
  assert.ok(/\.mc-neg\{color:#ff6b6b/.test(CT.ESTEIRA_MARGEM_CSS) && /white-space:nowrap/.test(CT.ESTEIRA_MARGEM_CSS));

  /* ═══ C — a cola ═══ */
  const manifesto = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
  const esteira = manifesto.content_scripts.find((c) => c.js.includes('ct-esteira.js'));
  assert.ok(esteira.js.indexOf('ct-esteira-margem.js') >= 0 && esteira.js.indexOf('ct-esteira-margem.js') < esteira.js.indexOf('ct-esteira.js'), 'o manifesto carrega a peça da margem ANTES do ct-esteira.js');
  assert.ok(manifesto.background.scripts.includes('bg-margem.js') && manifesto.background.scripts.indexOf('tb-empresas.js') < manifesto.background.scripts.indexOf('bg-margem.js'), 'o fundo (Firefox) carrega o bg-margem.js depois da ficha das empresas');
  const bgRaiz = fs.readFileSync(path.join(DIR, 'bg-toolbox.js'), 'utf8');
  assert.ok(/importScripts\([^)]*'tb-empresas\.js'[^)]*'bg-margem\.js'/.test(bgRaiz), 'o service worker (Chrome/Edge) importa o bg-margem.js');
  assert.ok(Number(manifesto.version.split('.')[2]) >= 40 || Number(manifesto.version.split('.')[1]) > 1 || Number(manifesto.version.split('.')[0]) > 2, 'a versão da Toolbox subiu (2.1.38 em diante): ' + manifesto.version);
  const ct = fs.readFileSync(path.join(DIR, 'ct-esteira.js'), 'utf8');
  /* as chamadas são LINHAS de código (não um comentário): depois de desenhar a grade e depois de mexer no preço */
  assert.ok(/ligarEdicaoGrade\(\);\n[\s\S]{0,900}\n\s*margemDeVerdadeNaGrade\(wrap\);/.test(ct), 'a grade pede a margem logo depois de desenhar');
  assert.ok(/textoMargem\(row\.custo, precoVenda\);\n\s*margemDeVerdadeNaCelula\(cell, 700\);/.test(ct), 'a célula refaz a margem depois que o preço muda');
  assert.ok(/^\s*\(typeof ESTEIRA_MARGEM_CSS === 'string' \? ESTEIRA_MARGEM_CSS : ''\) \+/m.test(ct), 'o estilo da MC entra no estilo da grade');
  /* e a cola RODA: as duas funções do ct-esteira.js, tiradas do arquivo, com a grade e o fundo de mentira */
  { const ini = ct.indexOf('  var _filaDaMargem = null;'), fim = ct.indexOf('  // ---- eventos de edicao inline ----', ini);
    assert.ok(ini > 0 && fim > ini, 'achei a cola no ct-esteira.js');
    /* 2.1.40: a consulta espera o cadastro do Bling; aqui ele responde vazio (o cadastro de verdade é do teste-toolbox-esteira-calc.js) */
    const SEM_CADASTRO = '\nfunction cadastroDaLinha() { return Promise.resolve({}); }';
    const mensagens = [];
    const chromeFalso = { runtime: { lastError: null, sendMessage: (msg, cb) => { mensagens.push(msg); setImmediate(() => cb(RESP)); } } };
    const linhas = [{ sku: 'MARTELO', p: { 'Mercado Livre': { preco: 120, promo: 100 }, Shopee: { preco: 90 }, SHEIN: { preco: 80 }, 'TikTok Shop': {} } }];
    const cola = new Function('gradeDados', 'chrome', 'esteiraMargemNaCelula', 'criarEsteiraMargem', 'esteiraCanalDoMarketplace', 'esteiraMargemEspera', 'setTimeout', 'clearTimeout',
      ct.slice(ini, fim) + SEM_CADASTRO + '\nreturn { margemDeVerdadeNaCelula: margemDeVerdadeNaCelula, margemDeVerdadeNaGrade: margemDeVerdadeNaGrade };');
    const relogios = [];
    const c = cola(linhas, chromeFalso, CT.esteiraMargemNaCelula, CT.criarEsteiraMargem, CT.esteiraCanalDoMarketplace, CT.esteiraMargemEspera, (f, ms) => { relogios.push({ f, ms }); return relogios.length; }, () => {});
    const celula = (mk) => { const a = {}; const marg = { textContent: '+70%', title: '', className: 'g-marg', getAttribute: (k) => (k in a ? a[k] : null), setAttribute: (k, v) => { a[k] = String(v); } }; return { marg, dataset: { cellr: '0', cellmk: mk }, querySelector: (s) => (s === '.g-marg' ? marg : null) }; };
    const cels = ['Mercado Livre', 'Shopee', 'SHEIN', 'TikTok Shop'].map(celula);
    c.margemDeVerdadeNaGrade({ querySelectorAll: (s) => (s === '.g-cell' ? cels : []) });
    await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r));
    assert.deepStrictEqual(mensagens.map((m) => [m.tipo, m.sku, m.precos]), [['TB_MARGEM_PRODUTO', 'MARTELO', { ml: 100 }], ['TB_MARGEM_PRODUTO', 'MARTELO', { shopee: 90 }]],
      'ao desenhar: uma consulta por célula de canal conhecido, com o preço de VENDA (a promoção quando há); a SHEIN e a célula sem preço não pedem');
    assert.deepStrictEqual(cels.map((x) => x.marg.textContent), ['P R$ 28,65 · 28,7%', 'R$ 28,00 · 28%', '+70%', ''], 'as células mostram a MC; a SHEIN fica como estava; sem preço, vazia');
    linhas[0].p.Shopee.preco = 95; c.margemDeVerdadeNaCelula(cels[1], 700);
    assert.deepStrictEqual([cels[1].marg.textContent, relogios.length, relogios[0].ms, mensagens.length], ['MC …', 1, 700, 2], 'ao digitar: "MC …" na hora e a consulta só depois de 700 ms parado');
    relogios[0].f(); await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r));
    assert.deepStrictEqual([mensagens[2].precos, cels[1].marg.textContent], [{ shopee: 95 }, 'R$ 28,00 · 28%']);
    /* Codex #1805: a consulta do preço de 95 ainda está a caminho quando a pessoa digita 97 — a resposta velha NÃO pode
       aparecer ao lado do preço novo durante os 700 ms de espera */
    { const presas = []; const chromeLento = { runtime: { lastError: null, sendMessage: (msg, cb) => { presas.push(cb); } } };
      const rel = []; const lento = cola(linhas, chromeLento, CT.esteiraMargemNaCelula, CT.criarEsteiraMargem, CT.esteiraCanalDoMarketplace, CT.esteiraMargemEspera, (f, ms) => { rel.push(f); return rel.length; }, () => {});
      const cl = celula('Shopee'); lento.margemDeVerdadeNaCelula(cl, 0); await new Promise((r) => setImmediate(r)); assert.strictEqual(presas.length, 1);
      linhas[0].p.Shopee.preco = 97; lento.margemDeVerdadeNaCelula(cl, 700);
      presas[0](RESP); await new Promise((r) => setImmediate(r));
      assert.strictEqual(cl.marg.textContent, 'MC …', 'a resposta do preço velho não é escrita enquanto a nova espera');
      rel[0](); await new Promise((r) => setImmediate(r)); presas[1](RESP); await new Promise((r) => setImmediate(r));
      assert.strictEqual(cl.marg.textContent, 'R$ 28,00 · 28%', 'a do preço novo é'); linhas[0].p.Shopee.preco = 95; }
    /* 2.1.39 — o produto SEM anúncio: a célula manda o código da categoria do ML marcada no cadastro do Bling (catML), e
       quando a categoria muda na grade o código muda junto (pelo id da lista da loja) */
    { const msgs = []; const chr = { runtime: { lastError: null, sendMessage: (msg, cb) => { msgs.push(msg); setImmediate(() => cb(RESP)); } } };
      const ls = [{ sku: 'NOVO', p: { 'Mercado Livre': { preco: 100, catML: 'MLB277421' }, Shopee: { preco: 90, catML: 'MLB277421' } } }];
      const cats = { 'Mercado Livre': [{ id: 'MLB111', nome: 'Martelos' }, { id: '987654', nome: 'Sem código' }] };
      const cola2 = new Function('gradeDados', 'gradeCats', 'chrome', 'esteiraMargemNaCelula', 'criarEsteiraMargem', 'esteiraCanalDoMarketplace', 'esteiraMargemEspera', 'esteiraCategoriaMLDoVinculo', 'setTimeout', 'clearTimeout',
        ct.slice(ini, fim) + SEM_CADASTRO + '\nreturn { margemDeVerdadeNaCelula: margemDeVerdadeNaCelula, catMLDaCategoria: catMLDaCategoria };');
      const g = cola2(ls, cats, chr, CT.esteiraMargemNaCelula, CT.criarEsteiraMargem, CT.esteiraCanalDoMarketplace, CT.esteiraMargemEspera, CT.esteiraCategoriaMLDoVinculo, setTimeout, clearTimeout);
      g.margemDeVerdadeNaCelula(celula('Mercado Livre'), 0); g.margemDeVerdadeNaCelula(celula('Shopee'), 0);
      await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r));
      assert.deepStrictEqual(msgs.map((m) => [m.precos, m.categoria_ml]), [[{ ml: 100 }, 'MLB277421'], [{ shopee: 90 }, undefined]], 'a categoria do ML só vai na consulta do Mercado Livre');
      assert.deepStrictEqual([g.catMLDaCategoria('Mercado Livre', 'Martelos'), g.catMLDaCategoria('Mercado Livre', 'Sem código'), g.catMLDaCategoria('Mercado Livre', 'Outra'), g.catMLDaCategoria('Shopee', 'Martelos')], ['MLB111', '', '', '']);
      /* outra categoria = outra consulta (não reaproveita a resposta da categoria antiga) */
      ls[0].p['Mercado Livre'].catML = 'MLB111'; g.margemDeVerdadeNaCelula(celula('Mercado Livre'), 0); await new Promise((r) => setImmediate(r));
      assert.deepStrictEqual([msgs.length, msgs[2].categoria_ml], [3, 'MLB111']);
      /* as três trocas de categoria da grade atualizam o código, e o seletor refaz a margem da célula */
      assert.ok(/row\.p\[mk\]\.catML = catMLDaCategoria\(mk, sel\.value\);\n\s*margemDeVerdadeNaCelula\(sel\.closest \? sel\.closest\('\.g-cell'\) : null, 0\);/.test(ct));
      { /* 2.1.54: o igualar virou peça (ct-esteira-geral.js) — roda de verdade; a grade manda a catMLDaCategoria */
        const linha = { p: { A: { vinc: true, preco: 10, cat: 'X' }, B: { vinc: true, preco: 9, cat: 'Y', catML: 'MLB9' } } };
        require('../toolbox-extensao/ct-esteira-geral.js').esteiraCopiarNaLinha(linha, { mk: 'A', preco: 10, promo: null, cat: 'X' }, ['A', 'B'], { geral: false, temCategoria: () => true, catML: (mk, nome) => mk + nome });
        assert.deepStrictEqual([linha.p.B.cat, linha.p.B.catAlterada, linha.p.B.catML], ['X', true, 'BX']); assert.ok(ct.includes('catML: catMLDaCategoria, temCategoria:')); }
      assert.ok(ct.includes('cd.cat = cm.cat; cd.catAlterada = true; cd.catML = catMLDaCategoria(mk, cm.cat);'));
      assert.ok(ct.includes("marcML[il] = typeof esteiraCategoriaMLDoVinculo === 'function' ? esteiraCategoriaMLDoVinculo(c) : ''; }") && /cat: marc\[idLoja\] \|\| '',\n\s*catML: marcML\[idLoja\] \|\| ''/.test(ct)); }
    /* o vínculo de categoria do Bling → o código do ML: só o que tem a cara de um código do ML */
    { const V = CT.esteiraCategoriaMLDoVinculo;
      assert.deepStrictEqual([V({ idLoja: 5, idCategoria: 'MLB277421', descricao: 'Pernas Mecânicas' }), V({ idCategoria: 998877, idCategoriaLoja: ' MLB5 ' }), V({ idCategoria: 12, qualquerCampo: 'MLB42', descricao: 'x' })], ['MLB277421', 'MLB5', 'MLB42']);
      assert.deepStrictEqual([V({ idCategoria: 12345, descricao: 'MLB não é isso' }), V({ a: 'MLB1', b: 'MLB2' }), V({ a: 'MLB1', b: 'MLB1' }), V(null), V('MLB1'), V({ idCategoria: 'mlb1' }), V({ idCategoria: 'MLB' }), V({ idCategoria: 'MLB12x' })], ['', '', 'MLB1', '', '', '', '', '']); }
    /* o fundo: a categoria vai na consulta só no formato do ML */
    assert.strictEqual(BG.tbMargemUrl(H, 'girassol-backup-offline', 'A', { ml: 100 }, 'MLB277421'), H + '/girassol-backup-offline/margem-do-produto?sku=A&ml=100&categoria_ml=MLB277421');
    for (const ruim of ['mlb1', 'MLB1&x=1', 'MLB', '', null, 123, 'MLB1 ']) assert.strictEqual(BG.tbMargemUrl(H, 'girassol-backup-offline', 'A', { ml: 100 }, ruim), H + '/girassol-backup-offline/margem-do-produto?sku=A&ml=100', String(ruim));
    { let url = null; const r = await BG.tbMargemPedir({ sku: 'A', precos: { ml: 100 }, categoria_ml: 'MLB277421' }, { ler: async () => ({ tb_empresa: 'girassol', sceKey: 'k' }), ficha: () => ({ checkout: 'girassol-backup-offline' }), fetch: async (u) => { url = u; return { ok: true, status: 200, json: async () => ({ ok: true }) }; } });
      assert.ok(r.ok && /&categoria_ml=MLB277421$/.test(url), url); }
    /* a célula: categoria só PREVISTA leva o ≈; a do cadastro e a do anúncio, não */
    { const base = { ok: true, classico: CONTA(33.65, 33.65), premium: CONTA(28.65, 28.65), avisos: ['SEM ANÚNCIO no ML com este SKU: a categoria é a que o ML PREVÊ pelo nome do produto — "Martelos" (MLB5678). Confira'] };
      const tx = (extra) => CT.esteiraTextoDaMargem('ml', { ok: true, dados: { canais: { ml: Object.assign({}, base, extra) } } });
      assert.strictEqual(tx({ sem_anuncio: true, categoria_prevista: { id: 'MLB5678', nome: 'Martelos' } }).texto, '≈C R$ 33,65 · 33,7%');
      assert.ok(/PREVÊ pelo nome/.test(tx({ sem_anuncio: true, categoria_prevista: { id: 'MLB5678' } }).titulo));
      assert.strictEqual(tx({ sem_anuncio: true, categoria_do_cadastro: 'MLB277421' }).texto, 'C R$ 33,65 · 33,7%');
      assert.strictEqual(tx({ tipo_do_anuncio: 'gold_pro' }).texto, 'P R$ 28,65 · 28,7%'); }
    c.margemDeVerdadeNaCelula(null, 0); c.margemDeVerdadeNaGrade(null);   /* sem célula ou sem grade: não lança */
    /* sem a peça carregada (extensão velha em cache): a grade segue como antes, sem erro */
    const semPeca = cola(linhas, chromeFalso, undefined, undefined, undefined, undefined, setTimeout, clearTimeout); const cs = celula('Shopee');
    semPeca.margemDeVerdadeNaCelula(cs, 0); assert.strictEqual(cs.marg.textContent, '+70%'); }
  /* nenhuma chave nem endereço do servidor na página do Bling: quem fala com o servidor é o fundo */
  const pagina = fs.readFileSync(path.join(DIR, 'ct-esteira-margem.js'), 'utf8');
  assert.ok(!/onrender\.com|X-Admin-Key|sceKey|tbBlingKey|storage\.local/.test(pagina), 'a peça da página não conhece o servidor nem as chaves');
  assert.ok(!/type\s*=\s*["']password/i.test(pagina + fs.readFileSync(path.join(DIR, 'bg-margem.js'), 'utf8')));

  _fim = true;
  console.log('ok — Toolbox 2.1.38: a grade da Esteira mostra a margem de contribuição de verdade (R$ e %) — o fundo pergunta ao servidor com a chave no cabeçalho (nunca na página do Bling), a célula mostra o tipo do anúncio no ML e a conta inteira no mouse, o que falta é "MC ?" e não número, a fila não repete consulta e o preço mais novo vence; 2.1.39: o produto sem anúncio vai com a categoria do ML marcada no cadastro do Bling, e a prevista leva o ≈');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
