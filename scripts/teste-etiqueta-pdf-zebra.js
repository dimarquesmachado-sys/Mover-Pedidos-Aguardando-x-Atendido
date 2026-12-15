'use strict';
/* 28/11 — ETIQUETA QUE SÓ EXISTE EM PDF (AMAZON) NA ZEBRA (painel-galpao.html).
   O caso (GOOD, sábado): pedido da Amazon — saiu só a DANFE 10x15 e a etiqueta de postagem não. "então não conseguimos postar hoje".
   A causa, lida no código: a etiqueta da Amazon não existe em ZPL (o Bling só a entrega em PDF). O painel pedia
   <prefixo>/etiqueta/<id>, recebia o 404 em texto ({"erro":"etiqueta não cacheada"}) e mandava ESSE TEXTO cru pra Zebra,
   que não imprime nada e não acusa; a DANFE saía em seguida, sozinha.

   O que se prova, rodando as funções de produção do painel com uma impressora de mentira:
   A. o que não é ZPL NUNCA é mandado cru pra Zebra;
   B. finalizando com "etiqueta + DANFE": etiqueta só em PDF → o PDF vai pra ZEBRA e a DANFE 10x15 em seguida;
      se o PDF falhar, o erro sobe e a DANFE NÃO sai sozinha;
   C. reimprimir / finalizar com NF em A4: mesma coisa — PDF na Zebra;
   D. etiqueta em ZPL (ML, Shopee…): tudo como era (fusão, fallback em duas, já-tem-DANFE);
   E. o painel de cada empresa leva o conserto, com o prefixo dela, e a versão subiu. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-galpao.html'), 'utf8');

const ini = html.indexOf('function ehZPL(z){'), fim = html.indexOf('function aplicarModoLabel(){');
assert.ok(ini > 0 && fim > ini, 'não achei o trecho de impressão do painel');
const TRECHO = html.slice(ini, fim).split('{{PREFIXO}}').join('/emp');
/* 15/12 (K1, A014): a impressão usa a etiqueta e o pedido DA TELA — as duas funções vêm do painel-pedido-da-tela.js (o de produção) */
const PDT = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-pedido-da-tela.js'), 'utf8');
const linhaDe = (ini) => { const i = PDT.indexOf(ini); assert.ok(i >= 0, 'painel-pedido-da-tela.js: ' + ini); return PDT.slice(i, PDT.indexOf('\n', i) + 1); };
const DA_TELA = linhaDe('function zplDe(id){') + linhaDe('function pedidoNaTela(id){');
const ZPL = '^XA^FO10,10^FDETIQUETA^FS^XZ', ERRO404 = '{"erro":"etiqueta não cacheada"}';

function nav(op) {
  op = op || {};
  const obs = { qz: [], buscas: [], abertas: [], toasts: [] };
  const cx = { obs, fundida: op.fundida === undefined ? { ok: false, status: 404, txt: '{"erro":"etiqueta não cacheada"}' } : op.fundida, etiqueta: op.etiqueta === undefined ? ERRO404 : op.etiqueta,
    pdf: op.pdf === undefined ? { ok: true, status: 200 } : op.pdf, danfe: op.danfe === undefined ? { ok: true } : op.danfe, modo: op.modo || 'zebra', madeira: !!op.madeira, jaTem: !!op.jaTem, qzFalha: op.qzFalha || null };
  const fetchFalso = async (u) => {
    obs.buscas.push(String(u));
    if (/\/etiqueta-fundida\//.test(u)) { if (cx.fundida === 'ESTOURA') throw new Error('rede'); return { ok: cx.fundida.ok, status: cx.fundida.status, text: async () => cx.fundida.txt }; }
    if (/\/etiqueta-pdf\//.test(u)) return { ok: cx.pdf.ok, status: cx.pdf.status, arrayBuffer: async () => new Uint8Array([37, 80, 68, 70]).buffer };
    if (/\/danfe-simp\//.test(u)) return { ok: cx.danfe.ok, status: cx.danfe.ok ? 200 : 502, text: async () => '^XA^FDDANFE^FS^XZ' };
    if (/\/etiqueta-madeira-zpl\//.test(u)) return { ok: false, status: 502, text: async () => '' };
    if (/\/etiqueta\//.test(u)) return { ok: /\^XA/.test(cx.etiqueta), status: 200, text: async () => cx.etiqueta };
    throw new Error('busca inesperada: ' + u);
  };
  const qz = { configs: { create: (p) => ({ impressora: p }) }, printers: { find: async () => ['Zebra ZD220', 'HP A4'] },
    print: async (cfg, dados) => { if (cx.qzFalha && cx.qzFalha.test(dados[0].type)) throw new Error('QZ recusou'); obs.qz.push([cfg.impressora, dados[0].type, dados[0].format, dados[0].type === 'raw' ? dados[0].data : 'PDF:' + dados[0].data]); } };
  const f = new Function('qz', 'fetch', 'location', 'window', 'localStorage', 'conectarQZ', 'getImpressora', 'toast', 'prompt', 'btoa', 'etiquetaJaTemDanfe', 'ehPedidoMadeira', '$',
    'let pedidoAtual = null, zplAtual = null, zplDoId = null;\n' + DA_TELA + TRECHO + '\nreturn { ehZPL, imprimirZPL, imprimirEtiquetaZebra, imprimirEtiqueta, imprimirPdfNaZebra, imprimirSimplificadoZebra, abre: (p, z) => { pedidoAtual = p; zplAtual = z; zplDoId = p && p.bling_id; } };')(
    qz, fetchFalso, { origin: 'https://x' }, { open: (u) => obs.abertas.push(u) }, { getItem: (k) => (k === 'gbkp_modo_etiq' ? cx.modo : null), setItem() {} },
    async () => {}, async () => 'Zebra ZD220', (m) => obs.toasts.push(m), () => null, (s) => Buffer.from(s, 'binary').toString('base64'), () => cx.jaTem, () => cx.madeira, () => null);
  cx.f = f;
  return cx;
}
const tique = () => new Promise((r) => setImmediate(r));
const PED = (extra) => Object.assign({ bling_id: '777', marketplace: 'amazon', nf: { id: 1, chave: '3'.repeat(44) } }, extra || {});
let _chegou = false;
process.on('exit', (c) => { if (c === 0 && !_chegou) { console.error('o teste parou no meio'); process.exitCode = 1; } });

(async () => {
  /* ═══ A. o que não é ZPL nunca vai cru pra Zebra ═══ */
  let n = nav();
  assert.deepStrictEqual([n.f.ehZPL(ZPL), n.f.ehZPL(ERRO404), n.f.ehZPL(''), n.f.ehZPL(null), n.f.ehZPL(undefined), n.f.ehZPL('%PDF-1.4'), n.f.ehZPL({ a: 1 })], [true, false, false, false, false, false, false]);
  for (const lixo of [ERRO404, '', null, undefined, '%PDF-1.4 ...', '<html>erro</html>']) { n = nav(); await assert.rejects(() => n.f.imprimirZPL(lixo), /não veio em ZPL/); assert.deepStrictEqual(n.obs.qz, [], 'nada foi pra Zebra: ' + JSON.stringify(lixo)); }
  n = nav(); await n.f.imprimirZPL(ZPL); assert.deepStrictEqual(n.obs.qz, [['Zebra ZD220', 'raw', 'command', ZPL]]);

  /* ═══ B. finalizar com "etiqueta + DANFE": a etiqueta da Amazon (só PDF) ═══ */
  n = nav(); n.f.abre(PED(), ERRO404);
  let r = await n.f.imprimirEtiquetaZebra('777'); await tique(); await tique();
  assert.deepStrictEqual(r, { fundida: false, duas: true, pdf: true });
  assert.deepStrictEqual(n.obs.qz, [['Zebra ZD220', 'pixel', 'pdf', 'PDF:JVBERg=='], ['Zebra ZD220', 'raw', 'command', '^XA^FDDANFE^FS^XZ']], 'a ETIQUETA em PDF na Zebra, e a DANFE 10x15 depois — nenhum texto de erro cru');
  assert.deepStrictEqual(n.obs.buscas, ['https://x/emp/etiqueta-pdf/777', 'https://x/emp/danfe-simp/777?zpl=1'], 'nem tenta a fusão (ela só funde ZPL)');
  /* sem NF: só a etiqueta */
  n = nav(); n.f.abre(PED({ nf: null }), ERRO404); r = await n.f.imprimirEtiquetaZebra('777'); await tique();
  assert.deepStrictEqual([r, n.obs.qz.map((x) => x[1])], [{ fundida: false, duas: false, pdf: true }, ['pixel']]);
  /* o PDF não veio / a Zebra recusou o PDF: o erro SOBE e a DANFE não sai sozinha */
  n = nav({ pdf: { ok: false, status: 404 } }); n.f.abre(PED(), ERRO404); await assert.rejects(() => n.f.imprimirEtiquetaZebra('777'), /PDF 404/); await tique(); assert.deepStrictEqual(n.obs.qz, [], 'sem etiqueta, a DANFE não sai sozinha');
  n = nav({ qzFalha: /pixel/ }); n.f.abre(PED(), ERRO404); await assert.rejects(() => n.f.imprimirEtiquetaZebra('777'), /QZ recusou/); await tique(); assert.deepStrictEqual(n.obs.qz, []);
  /* a DANFE falhando depois NÃO derruba a etiqueta que já saiu */
  n = nav({ danfe: { ok: false } }); n.f.abre(PED(), ERRO404); r = await n.f.imprimirEtiquetaZebra('777'); await tique(); await tique(); assert.deepStrictEqual([r.pdf, n.obs.qz.map((x) => x[1])], [true, ['pixel']]);
  /* qualquer coisa que não seja ZPL no lugar da etiqueta cai no PDF (vazio, nulo, o PDF em texto) */
  for (const z of ['', null, undefined, '%PDF-1.4']) { n = nav(); n.f.abre(PED(), z); r = await n.f.imprimirEtiquetaZebra('777'); await tique(); assert.strictEqual(n.obs.qz[0][1], 'pixel', JSON.stringify(z)); }

  /* ═══ C. reimprimir / finalizar com NF em A4 ═══ */
  n = nav(); n.f.abre(PED(), ERRO404); await n.f.imprimirEtiqueta('777', ERRO404);
  assert.deepStrictEqual([n.obs.qz, n.obs.buscas], [[['Zebra ZD220', 'pixel', 'pdf', 'PDF:JVBERg==']], ['/emp/etiqueta/777', 'https://x/emp/etiqueta-pdf/777']], 'o texto de erro recebido NÃO é reaproveitado como etiqueta: busca de novo e, sem ZPL, vai o PDF');
  n = nav(); await n.f.imprimirEtiqueta('777'); assert.deepStrictEqual(n.obs.qz.map((x) => x[1]), ['pixel'], 'reimprimir pela lista (sem ZPL em mãos)');
  n = nav({ etiqueta: ZPL }); await n.f.imprimirEtiqueta('777'); assert.deepStrictEqual(n.obs.qz, [['Zebra ZD220', 'raw', 'command', ZPL]]);
  n = nav({ etiqueta: 'outra' }); await n.f.imprimirEtiqueta('777', ZPL); assert.deepStrictEqual([n.obs.qz, n.obs.buscas], [[['Zebra ZD220', 'raw', 'command', ZPL]], []], 'com o ZPL em mãos, não busca de novo');
  n = nav({ pdf: { ok: false, status: 404 } }); await assert.rejects(() => n.f.imprimirEtiqueta('777', ERRO404), /PDF 404/);
  /* modo A4 segue abrindo o PDF no navegador */
  n = nav({ modo: 'a4' }); await n.f.imprimirEtiqueta('777', ERRO404); assert.deepStrictEqual([n.obs.abertas, n.obs.qz], [['https://x/emp/etiqueta-pdf/777'], []]);
  /* o finalizar com NF em A4 passa pelo imprimirEtiqueta (não manda o que tiver cru pra Zebra) */
  assert.ok(PDT.includes('try{ await imprimirEtiqueta(id, zplDe(id)); }   /* 28/11') && !/try\{ await imprimirZPL\(/.test(PDT));   /* (15/12, K1: o finalizar está no painel-pedido-da-tela.js) */

  /* ═══ D. etiqueta em ZPL: tudo como era ═══ */
  n = nav({ fundida: { ok: true, status: 200, txt: '^XA^FDFUNDIDA^FS^XZ' } }); n.f.abre(PED({ marketplace: 'ml' }), ZPL); r = await n.f.imprimirEtiquetaZebra('777');
  assert.deepStrictEqual([r, n.obs.qz], [{ fundida: true, duas: false }, [['Zebra ZD220', 'raw', 'command', '^XA^FDFUNDIDA^FS^XZ']]]);
  n = nav(); n.f.abre(PED({ marketplace: 'ml' }), ZPL); r = await n.f.imprimirEtiquetaZebra('777'); await tique(); await tique();
  assert.deepStrictEqual([r, n.obs.qz.map((x) => x[3])], [{ fundida: false, duas: true }, [ZPL, '^XA^FDDANFE^FS^XZ']], 'fusão recusada: etiqueta + DANFE em duas');
  n = nav({ fundida: 'ESTOURA' }); n.f.abre(PED({ marketplace: 'ml' }), ZPL); r = await n.f.imprimirEtiquetaZebra('777'); await tique(); assert.strictEqual(r.duas, true);
  n = nav({ jaTem: true }); n.f.abre(PED({ marketplace: 'shopee' }), ZPL); r = await n.f.imprimirEtiquetaZebra('777'); assert.deepStrictEqual([r, n.obs.qz.map((x) => x[3]), n.obs.buscas], [{ fundida: false, duas: false }, [ZPL], []]);
  n = nav(); n.f.abre(PED({ marketplace: 'ml', nf: null }), ZPL); r = await n.f.imprimirEtiquetaZebra('777'); assert.deepStrictEqual([r, n.obs.qz.map((x) => x[3])], [{ fundida: false, duas: false }, [ZPL]]);
  /* a fusão devolvendo lixo com 200 não vai cru pra Zebra: cai no jeito antigo */
  n = nav({ fundida: { ok: true, status: 200, txt: '<html>erro</html>' } }); n.f.abre(PED({ marketplace: 'ml' }), ZPL); r = await n.f.imprimirEtiquetaZebra('777'); await tique(); await tique();
  assert.deepStrictEqual([r, n.obs.qz.map((x) => x[3])], [{ fundida: false, duas: true }, [ZPL, '^XA^FDDANFE^FS^XZ']]);

  /* ═══ E. o painel de cada empresa ═══ */
  const Pn = require('../lib/checkout/painel/painel-galpao');
  for (const pasta of ['girassol-backup-offline', 'amb-checkout-offline', 'good-checkout-offline']) {
    const mk = require(path.join(raiz, pasta, 'painel-marca.js'));
    const pg = Pn.renderizar(mk);
    assert.ok(pg.includes("function urlEtiquetaPdf(id){ return location.origin+'" + mk.PREFIXO + "/etiqueta-pdf/'+id; }") && pg.includes('if(!ehZPL(zpl)){') && pg.includes("if(!ehZPL(zpl)) throw new Error('a etiqueta não veio em ZPL"), pasta + ': o painel leva o conserto, com o prefixo dela');
    assert.ok(!('UI_BUILD' in mk) && pg.includes("const UI_BUILD = '" + require('../lib/checkout/versao-checkout').painel() + "';"), pasta + ': a versão do painel é a automática (11/12/2026: a marca das telas dele — ninguém sobe número)');
  }
  assert.ok(html.split('\n').length < 3000, 'o painel passou do teto de ~3.000 linhas');
  _chegou = true;
  console.log('ok — etiqueta só em PDF (Amazon) na Zebra: o que não é ZPL nunca vai cru pra impressora; o PDF da etiqueta sai na Zebra e a DANFE 10x15 depois; se o PDF falhar o erro aparece e a DANFE não sai sozinha; etiqueta em ZPL segue como era; nas três empresas');
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
